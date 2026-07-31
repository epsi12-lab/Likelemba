import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Tontine, TontineStatus } from '../../common/entities/tontine.entity';
import { Membership, MembershipRole } from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Transaction, TransactionStatus } from '../../common/entities/transaction.entity';
import { CreateTontineDto } from './dto/create-tontine.dto';

@Injectable()
export class TontinesService { private readonly logger = new Logger(TontinesService.name);
  constructor(
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
  ) {}

  async create(createTontineDto: CreateTontineDto, creatorId: string): Promise<Tontine> {
    const invite_code = this.generateInviteCode();
    const tontine = this.tontineRepository.create({
      ...createTontineDto,
      creator_id: creatorId,
      invite_code,
    });

    const savedTontine = await this.tontineRepository.save(tontine);

    // Le créateur devient automatiquement l'ADMIN du groupe
    const membership = this.membershipRepository.create({
      tontine_id: savedTontine.id,
      user_id: creatorId,
      role: MembershipRole.ADMIN,
      position: 1, // Par défaut, l'admin est le premier, pourra être modifié
    });

    await this.membershipRepository.save(membership);

    return savedTontine;
  }

  private generateInviteCode(): string {
    // Génère un code court de type LIK-XXXX
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `LIK-${code}`;
  }

  async join(inviteCode: string, userId: string): Promise<Membership> {
    // Trouver la tontine par son code d'invitation ou son ID
    const tontine = await this.tontineRepository.findOne({
      where: [{ invite_code: inviteCode }, { id: (inviteCode && inviteCode.length === 36) ? inviteCode : undefined }],
    });

    if (!tontine) {
      throw new NotFoundException('Tontine non trouvée avec ce code');
    }

    const tontineId = tontine.id;
    const existingCycles = await this.cycleRepository.find({ where: { tontine_id: tontineId } });
    if (existingCycles.some(c => c.status === "PAID")) {
      throw new BadRequestException("Impossible de rejoindre une tontine ayant déjà validé un cycle.");
    }

    // Vérifier si déjà membre
    const existing = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (existing) return existing;

    // Compter les membres actuels pour définir la position
    const count = await this.membershipRepository.count({
      where: { tontine_id: tontineId },
    });

    const membership = this.membershipRepository.create({
      tontine_id: tontineId,
      user_id: userId,
      role: MembershipRole.MEMBER,
      position: count + 1,
    });

    return this.membershipRepository.save(membership);
  }

  async findAll(
    userId: string,
    options: { page?: number; limit?: number; status?: string[]; search?: string; year?: number } = {},
  ): Promise<{ data: Tontine[]; total: number; page: number; limit: number; totalPages: number }> {
    const page = options.page && options.page > 0 ? options.page : 1;
    const limit = options.limit && options.limit > 0 ? Math.min(options.limit, 100) : 100;

    const validStatuses = (options.status ?? []).filter((s): s is TontineStatus =>
      Object.values(TontineStatus).includes(s as TontineStatus),
    );

    const qb = this.membershipRepository
      .createQueryBuilder('membership')
      .innerJoinAndSelect('membership.tontine', 'tontine')
      .where('membership.user_id = :userId', { userId });

    if (validStatuses.length > 0) {
      qb.andWhere('tontine.status IN (:...validStatuses)', { validStatuses });
    }
    if (options.search) {
      qb.andWhere('tontine.name ILIKE :search', { search: `%${options.search}%` });
    }
    if (options.year) {
      qb.andWhere('EXTRACT(YEAR FROM tontine.created_at) = :year', { year: options.year });
    }

    qb.orderBy('tontine.created_at', 'DESC');

    const total = await qb.getCount();
    const memberships = await qb.skip((page - 1) * limit).take(limit).getMany();

    // Récupérer les cycles et le nombre de membres pour chaque tontine
    const data = await Promise.all(
      memberships.map(async (m) => {
        const tontine = m.tontine as any;
        const [cycles, memberCount] = await Promise.all([
          this.cycleRepository.find({
            where: { tontine_id: tontine.id },
            relations: ['beneficiary'],
            order: { start_date: 'ASC' },
          }),
          this.membershipRepository.count({ where: { tontine_id: tontine.id } }),
        ]);
        // Assigner le numéro à chaque cycle
        cycles.forEach((cycle: Cycle, index: number) => {
          (cycle as any).number = index + 1;
        });
        tontine.cycles = cycles;
        tontine.member_count = memberCount;
        return tontine;
      })
    );

    return { data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async findOne(id: string, userId: string): Promise<Tontine> {
    const tontine = await this.tontineRepository.findOne({
      where: { id },
      relations: ['creator'],
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    const requesterMembership = await this.membershipRepository.findOne({
      where: { tontine_id: id, user_id: userId },
    });
    if (!requesterMembership) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }

    // Récupérer les membres
    const memberships = await this.membershipRepository.find({
      where: { tontine_id: id },
      relations: ['user'],
      order: { position: 'ASC' },
    });

    // On peut attacher les membres dynamiquement ou renvoyer un objet personnalisé
    (tontine as any).members = memberships;
    
    // Récupérer les cycles avec bénéficiaire
    const cycles = await this.cycleRepository.find({
      where: { tontine_id: id },
      relations: ['beneficiary'],
      order: { start_date: 'ASC' },
    });
    
    // AJOUT : Calculer les numéros dynamiquement
    cycles.forEach((cycle, index) => {
      (cycle as any).number = index + 1;
    });

    (tontine as any).cycles = cycles;

    // Historique des transactions du groupe (toutes les cotisations/versements/
    // frais de tous les membres, pour la transparence sur la fiche tontine)
    const cycleIds = cycles.map((c) => c.id);
    const transactions = cycleIds.length > 0
      ? await this.transactionRepository.find({
          where: { cycle_id: In(cycleIds) },
          order: { created_at: 'DESC' },
        })
      : [];
    (tontine as any).transactions = transactions;

    return tontine;
  }

  async update(id: string, userId: string, updateData: Partial<CreateTontineDto>): Promise<Tontine> {
    const tontine = await this.findOne(id, userId);
    
    // Vérifier si l'utilisateur est l'admin
    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: id, user_id: userId, role: MembershipRole.ADMIN },
    });

    if (!membership) {
      throw new ForbiddenException("Seul l'administrateur peut modifier la tontine");
    }

    // Liste blanche explicite : on ne recopie jamais updateData tel quel sur
    // l'entité (mass assignment), et le montant/la devise/la fréquence sont
    // figés une fois la tontine démarrée (les cotisations déjà en cours
    // reposent dessus).
    const editableFields: Array<keyof CreateTontineDto> = ['name', 'description'];
    const lockedOnceStarted: Array<keyof CreateTontineDto> = ['amount_per_member', 'currency', 'frequency', 'selection_method'];

    for (const field of lockedOnceStarted) {
      if (updateData[field] === undefined) continue;
      if (tontine.status !== TontineStatus.PENDING) {
        throw new BadRequestException(
          'Le montant, la devise, la fréquence et le mode de sélection ne peuvent plus être modifiés une fois la tontine démarrée',
        );
      }
      (tontine as any)[field] = updateData[field];
    }

    for (const field of editableFields) {
      if (updateData[field] !== undefined) {
        (tontine as any)[field] = updateData[field];
      }
    }

    return this.tontineRepository.save(tontine);
  }

  async removeMember(tontineId: string, adminId: string, memberId: string): Promise<void> {
    // Vérifier si adminId est bien admin
    const adminMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: adminId, role: MembershipRole.ADMIN },
    });

    if (!adminMembership) {
      throw new NotFoundException('Only admin can remove members');
    }

    // On ne peut pas se supprimer soi-même si on est admin
    if (adminId === memberId) {
      throw new NotFoundException('Admin cannot remove themselves');
    }
    const cycles = await this.cycleRepository.find({ where: { tontine_id: tontineId } });
    if (cycles.some(c => c.status === "PAID")) {
      throw new BadRequestException("Impossible de retirer un membre après la validation du premier cycle.");
    }

    const memberMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: memberId },
    });

    if (!memberMembership) {
      throw new NotFoundException('Member not found');
    }

    await this.membershipRepository.remove(memberMembership);
    const remaining = await this.membershipRepository.count({ where: { tontine_id: tontineId } });
    if (remaining < 2) {
      const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
      if (tontine && tontine.status === TontineStatus.ACTIVE) {
        tontine.status = TontineStatus.PENDING;
        await this.tontineRepository.save(tontine);
      }
    }
  }

  async delete(id: string, userId: string): Promise<void> {
    this.logger.log(`Tentative suppression tontine: ${id}`);
    const tontine = await this.tontineRepository.findOne({ where: { id } });
    if (!tontine) throw new NotFoundException("Tontine not found");
    if (tontine.creator_id !== userId) throw new NotFoundException('Seul le créateur peut supprimer');

    const cycles = await this.cycleRepository.find({ where: { tontine_id: id } });
    const cycleIds = cycles.map((c) => c.id);

    // Historique immuable : une tontine ayant déjà eu de l'argent réel
    // (au moins une transaction validée) ne peut plus être supprimée.
    if (cycleIds.length > 0) {
      const successfulTransaction = await this.transactionRepository.findOne({
        where: { cycle_id: In(cycleIds), status: TransactionStatus.SUCCESS },
      });
      if (successfulTransaction) {
        throw new BadRequestException(
          'Impossible de supprimer une tontine ayant des transactions validées (historique immuable)',
        );
      }
    }

    try {
        for (const cycle of cycles) {
             await this.transactionRepository.delete({ cycle_id: cycle.id });
        }
        if (cycles.length > 0) await this.cycleRepository.remove(cycles);
        await this.membershipRepository.delete({ tontine_id: id });
        await this.tontineRepository.remove(tontine);
        this.logger.log(`Tontine ${id} supprimée`);
    } catch (e) {
        this.logger.error(`Erreur delete tontine ${id}`, e);
        throw new BadRequestException('Erreur lors de la suppression de la tontine');
    }
  }
}
