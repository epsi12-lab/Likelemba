import { randomInt } from 'crypto';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
  Logger,
  OnModuleInit,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import {
  Tontine,
  TontineStatus,
  SelectionMethod,
} from '../../common/entities/tontine.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { Transaction } from '../../common/entities/transaction.entity';
import { AuthService } from '../auth/auth.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { computeSchedule, localDate } from './schedule';
import { ActivityService } from '../activity/activity.service';
import { ActivityType } from '../../common/entities/activity-event.entity';

@Injectable()
export class CyclesService implements OnModuleInit {
  private readonly logger = new Logger(CyclesService.name);

  async onModuleInit() {
    try {
      // Migration automatique des anciens statuts 'OPEN' vers 'ACTIVE'
      const result = await this.cycleRepository.update(
        { status: CycleStatus.OPEN } as any,
        { status: CycleStatus.ACTIVE },
      );
      if (result.affected && result.affected > 0) {
        this.logger.log(
          `Migration: ${result.affected} cycles 'OPEN' mis à jour en 'ACTIVE'`,
        );
      }
    } catch (e) {
      this.logger.error('Erreur lors de la migration des cycles OPEN', e);
    }
  }

  constructor(
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @Inject(forwardRef(() => AuthService))
    private authService: AuthService,
    private activity: ActivityService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleDailyChecks() {
    this.logger.log('Lancement de la vérification quotidienne des cycles...');
    await this.checkDelayedCycles();
    await this.sendPaymentReminders();
  }

  async checkDelayedCycles() {
    const now = new Date();

    // Trouver les cycles ouverts dont la date de fin est passée
    const delayedCycles = await this.cycleRepository.find({
      where: {
        status: CycleStatus.ACTIVE,
        // TypeORM n'aime pas trop les comparaisons directes de dates en 'where' objet simple pour 'lessThan'
        // On utilisera une QueryBuilder ou on filtrera après pour plus de sûreté dans le MVP
      },
      relations: ['tontine'],
    });

    for (const cycle of delayedCycles) {
      // En retard une fois le délai de grâce écoulé, pas dès l'échéance.
      if ((cycle.grace_until ?? this.dueAt(cycle)) < now) {
        cycle.status = CycleStatus.DELAYED;
        await this.cycleRepository.save(cycle);
        this.logger.warn(`Cycle ${cycle.id} marqué comme EN RETARD`);

        // Notification de retard
        this.simulateNotification(
          cycle.beneficiary_id,
          'Retard de paiement',
          `Le cycle de votre tontine ${cycle.tontine.name} est en retard.`,
        );
      }
    }
  }

  async sendPaymentReminders() {
    const now = new Date();

    const activeCycles = await this.cycleRepository.find({
      where: { status: CycleStatus.ACTIVE },
      relations: ['tontine'],
    });

    for (const cycle of activeCycles) {
      // Comparaisons de dates dans le fuseau de la tontine, pas du serveur.
      const tz = cycle.tontine.timezone;
      const dueDay = localDate(this.dueAt(cycle), tz);
      const today = localDate(now, tz);
      const tomorrow = localDate(new Date(now.getTime() + 86_400_000), tz);

      // Rappel J-1
      if (dueDay === tomorrow) {
        const members = await this.membershipRepository.find({
          where: { tontine_id: cycle.tontine_id },
        });
        for (const member of members) {
          this.simulateNotification(
            member.user_id,
            'Rappel Cotisation (J-1)',
            `Demain est le jour de cotisation pour le groupe ${cycle.tontine.name}.`,
          );
        }
      }

      // Rappel Jour J
      if (dueDay === today) {
        const members = await this.membershipRepository.find({
          where: { tontine_id: cycle.tontine_id },
        });
        for (const member of members) {
          this.simulateNotification(
            member.user_id,
            "C'est le Jour J !",
            `Aujourd'hui est le jour limite pour votre cotisation dans ${cycle.tontine.name}.`,
          );
        }
      }
    }
  }

  /** Échéance du tour ; repli sur end_date pour les tours créés avant l'étape 3a. */
  private dueAt(cycle: Cycle): Date {
    return cycle.due_at ?? new Date(cycle.end_date);
  }

  private simulateNotification(userId: string, title: string, body: string) {
    // Dans le MVP, on logue simplement
    this.logger.log(`[NOTIFICATION pour ${userId}] ${title}: ${body}`);
  }

  async createInitialCycle(
    tontineId: string,
    requesterId: string,
  ): Promise<Cycle> {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    // Seul l'admin de la tontine peut la démarrer
    const adminMembership = await this.membershipRepository.findOne({
      where: {
        tontine_id: tontineId,
        user_id: requesterId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!adminMembership) {
      throw new ForbiddenException(
        "Seul l'administrateur de la tontine peut la démarrer",
      );
    }

    const memberships = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
      order: { position: 'ASC' },
    });

    if (memberships.length < 2) {
      throw new BadRequestException(
        'Une tontine doit avoir au moins 2 membres pour pouvoir être démarrée.',
      );
    }

    const beneficiaryMembership = this.pickNextBeneficiary(
      memberships,
      tontine.selection_method,
    );

    const schedule = computeSchedule(
      new Date(),
      tontine.frequency,
      tontine.timezone,
      tontine.grace_days,
    );

    const cycle = this.cycleRepository.create({
      tontine_id: tontineId,
      beneficiary_id: beneficiaryMembership.user_id,
      start_date: schedule.start_date,
      end_date: schedule.end_date,
      due_at: schedule.due_at,
      grace_until: schedule.grace_until,
      status: CycleStatus.ACTIVE,
    });

    // Mettre à jour le statut de la tontine
    tontine.status = TontineStatus.ACTIVE;
    await this.tontineRepository.save(tontine);

    const saved = await this.cycleRepository.save(cycle);
    await this.activity.record(
      tontineId,
      requesterId,
      ActivityType.TONTINE_STARTED,
      {
        cycle_id: saved.id,
        beneficiary_id: saved.beneficiary_id,
      },
    );
    return saved;
  }

  /**
   * Clôture le tour en cours : désigne le prochain bénéficiaire et crée son
   * cycle, ou termine la tontine si tous les membres sont passés.
   * Appelé après qu'un versement (payout) a été confirmé.
   */
  async advanceCycle(tontineId: string): Promise<Cycle | null> {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    const memberships = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
      order: { position: 'ASC' },
    });

    const pastCycles = await this.cycleRepository.find({
      where: { tontine_id: tontineId },
    });
    const usedBeneficiaryIds = new Set(pastCycles.map((c) => c.beneficiary_id));
    const remaining = memberships.filter(
      (m) => !usedBeneficiaryIds.has(m.user_id),
    );

    if (remaining.length === 0) {
      tontine.status = TontineStatus.COMPLETED;
      await this.tontineRepository.save(tontine);
      return null;
    }

    const nextMembership = this.pickNextBeneficiary(
      remaining,
      tontine.selection_method,
    );

    const schedule = computeSchedule(
      new Date(),
      tontine.frequency,
      tontine.timezone,
      tontine.grace_days,
    );

    const cycle = this.cycleRepository.create({
      tontine_id: tontineId,
      beneficiary_id: nextMembership.user_id,
      start_date: schedule.start_date,
      end_date: schedule.end_date,
      due_at: schedule.due_at,
      grace_until: schedule.grace_until,
      status: CycleStatus.ACTIVE,
    });

    return this.cycleRepository.save(cycle);
  }

  /**
   * Désigne le prochain bénéficiaire parmi les membres restants.
   * En ordre FIXE, l'administrateur passe toujours en dernier (crédibilité :
   * celui qui gère le groupe ne doit pas apparaître comme se servant en
   * premier) ; il n'est choisi que s'il ne reste plus aucun autre membre.
   */
  private pickNextBeneficiary(
    candidates: Membership[],
    selectionMethod: SelectionMethod,
  ): Membership {
    if (selectionMethod === SelectionMethod.RANDOM) {
      // Tirage au sort : générateur cryptographique, pour qu'aucun membre ne
      // puisse prédire ni influencer l'ordre de passage.
      return candidates[randomInt(candidates.length)];
    }
    const nonAdmin = candidates.filter((m) => m.role !== MembershipRole.ADMIN);
    const pool = nonAdmin.length > 0 ? nonAdmin : candidates;
    return pool[0];
  }

  async deleteByTontine(tontineId: string): Promise<void> {
    const cycles = await this.cycleRepository.find({
      where: { tontine_id: tontineId },
    });

    // Si on veut aussi supprimer les transactions ici,
    // il faudrait injecter TransactionRepository ou utiliser QueryRunner.
    // Pour l'instant on garde la logique dans TontinesService pour la simplicité du fix.
    if (cycles.length > 0) {
      await this.cycleRepository.remove(cycles);
    }
  }

  /**
   * Récupère un cycle, en vérifiant que l'appelant est bien membre de la
   * tontine concernée (évite qu'un utilisateur consulte un cycle au hasard).
   */
  async findOneForUser(id: string, userId: string): Promise<Cycle> {
    const cycle = await this.cycleRepository.findOne({
      where: { id },
      relations: ['tontine', 'beneficiary'],
    });
    if (!cycle) {
      throw new NotFoundException('Cycle not found');
    }

    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: cycle.tontine_id, user_id: userId },
    });
    if (!membership) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }

    return cycle;
  }

  async findByTontine(tontineId: string): Promise<Cycle[]> {
    return this.cycleRepository.find({
      where: { tontine_id: tontineId },
      order: { start_date: 'DESC' },
    });
  }
}
