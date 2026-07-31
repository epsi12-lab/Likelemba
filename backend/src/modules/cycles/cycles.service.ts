import { Injectable, NotFoundException, ForbiddenException, Inject, forwardRef, Logger, OnModuleInit, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { Tontine, TontineStatus, SelectionMethod } from '../../common/entities/tontine.entity';
import { Membership, MembershipRole } from '../../common/entities/membership.entity';
import { Transaction, TransactionType, TransactionStatus } from '../../common/entities/transaction.entity';
import { User } from '../../common/entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { Cron, CronExpression } from '@nestjs/schedule';

// Points retirés au score de confiance d'un membre par cotisation en retard
const TRUST_SCORE_DELAY_PENALTY = 5;

@Injectable()
export class CyclesService implements OnModuleInit {
  private readonly logger = new Logger(CyclesService.name);

  async onModuleInit() {
    try {
      // Migration automatique des anciens statuts 'OPEN' vers 'ACTIVE'
      const result = await this.cycleRepository.update({ status: CycleStatus.OPEN } as any, { status: CycleStatus.ACTIVE });
      if (result.affected && result.affected > 0) {
        this.logger.log(`Migration: ${result.affected} cycles 'OPEN' mis à jour en 'ACTIVE'`);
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
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @Inject(forwardRef(() => AuthService))
    private authService: AuthService,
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
      if (new Date(cycle.end_date) < now) {
        cycle.status = CycleStatus.DELAYED;
        await this.cycleRepository.save(cycle);
        this.logger.warn(`Cycle ${cycle.id} marqué comme EN RETARD`);

        // Notification de retard
        this.simulateNotification(
          cycle.beneficiary_id,
          'Retard de paiement',
          `Le cycle de votre tontine ${cycle.tontine.name} est en retard.`,
        );

        await this.penalizeLateContributors(cycle);
      }
    }
  }

  /**
   * Réduit le score de confiance des membres qui n'ont pas encore cotisé
   * pour ce cycle (le bénéficiaire du cycle en cours n'est jamais pénalisé,
   * il ne cotise pas à son propre tour).
   */
  private async penalizeLateContributors(cycle: Cycle) {
    const members = await this.membershipRepository.find({ where: { tontine_id: cycle.tontine_id } });
    const successfulContributions = await this.transactionRepository.find({
      where: { cycle_id: cycle.id, type: TransactionType.CONTRIBUTION, status: TransactionStatus.SUCCESS },
    });
    const paidUserIds = new Set(successfulContributions.map((t) => t.user_id));

    const lateMembers = members.filter(
      (m) => m.user_id !== cycle.beneficiary_id && !paidUserIds.has(m.user_id),
    );

    for (const member of lateMembers) {
      await this.userRepository
        .createQueryBuilder()
        .update(User)
        .set({ trust_score: () => `GREATEST(trust_score - ${TRUST_SCORE_DELAY_PENALTY}, 0)` })
        .where('id = :id', { id: member.user_id })
        .execute();
    }

    if (lateMembers.length > 0) {
      this.logger.warn(
        `Score de confiance réduit de ${TRUST_SCORE_DELAY_PENALTY} pour ${lateMembers.length} membre(s) en retard sur le cycle ${cycle.id}`,
      );
    }
  }

  async sendPaymentReminders() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const today = new Date();

    const activeCycles = await this.cycleRepository.find({
      where: { status: CycleStatus.ACTIVE },
      relations: ['tontine'],
    });

    for (const cycle of activeCycles) {
      const endDate = new Date(cycle.end_date);
      
      // Rappel J-1
      if (this.isSameDay(endDate, tomorrow)) {
        const members = await this.membershipRepository.find({ where: { tontine_id: cycle.tontine_id } });
        for (const member of members) {
          this.simulateNotification(
            member.user_id,
            'Rappel Cotisation (J-1)',
            `Demain est le jour de cotisation pour le groupe ${cycle.tontine.name}.`,
          );
        }
      }
      
      // Rappel Jour J
      if (this.isSameDay(endDate, today)) {
        const members = await this.membershipRepository.find({ where: { tontine_id: cycle.tontine_id } });
        for (const member of members) {
          this.simulateNotification(
            member.user_id,
            'C\'est le Jour J !',
            `Aujourd'hui est le jour limite pour votre cotisation dans ${cycle.tontine.name}.`,
          );
        }
      }
    }
  }

  private isSameDay(d1: Date, d2: Date): boolean {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  }

  private simulateNotification(userId: string, title: string, body: string) {
    // Dans le MVP, on logue simplement
    this.logger.log(`[NOTIFICATION pour ${userId}] ${title}: ${body}`);
  }

  async createInitialCycle(tontineId: string, requesterId: string): Promise<Cycle> {
    const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    // Seul l'admin de la tontine peut la démarrer
    const adminMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: requesterId, role: MembershipRole.ADMIN },
    });
    if (!adminMembership) {
      throw new ForbiddenException("Seul l'administrateur de la tontine peut la démarrer");
    }

    // Vérifier s'il y a au moins 2 membres
    const memberCount = await this.membershipRepository.count({
      where: { tontine_id: tontineId },
    });

    if (memberCount < 2) {
      throw new BadRequestException('Une tontine doit avoir au moins 2 membres pour pouvoir être démarrée.');
    }

    // Trouver le membre en position 1 pour le premier cycle
    const beneficiaryMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, position: 1 },
    });

    if (!beneficiaryMembership) {
      throw new NotFoundException('No member found for the first position');
    }

    const startDate = new Date();
    const endDate = this.calculateEndDate(startDate, tontine.frequency);

    const cycle = this.cycleRepository.create({
      tontine_id: tontineId,
      beneficiary_id: beneficiaryMembership.user_id,
      start_date: startDate,
      end_date: endDate,
      status: CycleStatus.ACTIVE,
    });

    // Mettre à jour le statut de la tontine
    tontine.status = TontineStatus.ACTIVE;
    await this.tontineRepository.save(tontine);

    return this.cycleRepository.save(cycle);
  }

  /**
   * Clôture le tour en cours : désigne le prochain bénéficiaire et crée son
   * cycle, ou termine la tontine si tous les membres sont passés.
   * Appelé après qu'un versement (payout) a été confirmé.
   */
  async advanceCycle(tontineId: string): Promise<Cycle | null> {
    const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    const memberships = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
      order: { position: 'ASC' },
    });

    const pastCycles = await this.cycleRepository.find({ where: { tontine_id: tontineId } });
    const usedBeneficiaryIds = new Set(pastCycles.map((c) => c.beneficiary_id));
    const remaining = memberships.filter((m) => !usedBeneficiaryIds.has(m.user_id));

    if (remaining.length === 0) {
      tontine.status = TontineStatus.COMPLETED;
      await this.tontineRepository.save(tontine);
      return null;
    }

    const nextMembership =
      tontine.selection_method === SelectionMethod.RANDOM
        ? remaining[Math.floor(Math.random() * remaining.length)]
        : remaining[0];

    const startDate = new Date();
    const endDate = this.calculateEndDate(startDate, tontine.frequency);

    const cycle = this.cycleRepository.create({
      tontine_id: tontineId,
      beneficiary_id: nextMembership.user_id,
      start_date: startDate,
      end_date: endDate,
      status: CycleStatus.ACTIVE,
    });

    return this.cycleRepository.save(cycle);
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

  private calculateEndDate(startDate: Date, frequency: string): Date {
    const endDate = new Date(startDate);
    if (frequency === 'DAILY') {
      endDate.setDate(endDate.getDate() + 1);
    } else if (frequency === 'WEEKLY') {
      endDate.setDate(endDate.getDate() + 7);
    } else if (frequency === 'MONTHLY') {
      endDate.setMonth(endDate.getMonth() + 1);
    }
    
    // Définir l'heure limite à 18h00
    endDate.setHours(18, 0, 0, 0);
    
    return endDate;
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
