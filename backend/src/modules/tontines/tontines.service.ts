import { randomInt } from 'crypto';
import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not } from 'typeorm';
import {
  MAX_GRACE_DAYS,
  SelectionMethod,
  Tontine,
  TontineStatus,
} from '../../common/entities/tontine.entity';
import { fromMinor, toMinor } from '../../common/money';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import {
  Transaction,
  TransactionStatus,
} from '../../common/entities/transaction.entity';
import {
  Declaration,
  DeclarationStatus,
} from '../../common/entities/declaration.entity';
import {
  ActivityEvent,
  ActivityType,
} from '../../common/entities/activity-event.entity';
import { ActivityService } from '../activity/activity.service';
import { ReliabilityService } from '../reliability/reliability.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../../common/entities/notification.entity';
import { computeRotation } from '../cycles/rotation';
import { SwapStatus, TurnSwap } from '../../common/entities/turn-swap.entity';
import {
  JoinRequest,
  JoinRequestStatus,
} from '../../common/entities/join-request.entity';
import { DeclarationProof } from '../../common/entities/declaration-proof.entity';
import {
  Bucket,
  FILE_STORAGE,
  type FileStorage,
} from '../storage/file-storage';
import { CreateTontineDto } from './dto/create-tontine.dto';
import { UpdateTontineDto } from './dto/tontine-actions.dto';

// Durée de validité d'un code/lien d'invitation avant qu'il ne faille le
// régénérer (sécurité : un lien partagé il y a des mois ne doit pas rester
// utilisable indéfiniment).
const INVITE_CODE_TTL_DAYS = 7;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Code saisi à la main : majuscules, sans espaces, tirets remis si besoin
 * (« lik7kq2m9xa » devient « LIK-7KQ2-M9XA »). Les anciens codes à 4
 * caractères restent acceptés jusqu'à leur expiration.
 */
export function normalizeInviteCode(input: string): string {
  const compact = input.toUpperCase().replace(/[\s-]/g, '');
  const body = compact.startsWith('LIK') ? compact.slice(3) : compact;
  if (body.length === 8) return `LIK-${body.slice(0, 4)}-${body.slice(4)}`;
  if (body.length === 4) return `LIK-${body}`;
  return input.trim().toUpperCase();
}

@Injectable()
export class TontinesService {
  private readonly logger = new Logger(TontinesService.name);
  constructor(
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(Declaration)
    private declarationRepository: Repository<Declaration>,
    @InjectRepository(ActivityEvent)
    private activityRepository: Repository<ActivityEvent>,
    private activity: ActivityService,
    @InjectRepository(DeclarationProof)
    private proofRepository: Repository<DeclarationProof>,
    @Inject(FILE_STORAGE) private storage: FileStorage,
    private reliability: ReliabilityService,
    @InjectRepository(TurnSwap)
    private swapRepository: Repository<TurnSwap>,
    @InjectRepository(JoinRequest)
    private joinRequestRepository: Repository<JoinRequest>,
    private notifications: NotificationsService,
  ) {}

  /** Un membre qui part : ses demandes d'échange ouvertes sont annulées. */
  private async cancelOpenSwaps(tontineId: string, userId: string) {
    const open = In([SwapStatus.PENDING_TARGET, SwapStatus.PENDING_ADMIN]);
    await this.swapRepository.update(
      { tontine_id: tontineId, requester_id: userId, status: open },
      { status: SwapStatus.CANCELLED },
    );
    await this.swapRepository.update(
      { tontine_id: tontineId, target_id: userId, status: open },
      { status: SwapStatus.CANCELLED },
    );
  }

  async create(
    createTontineDto: CreateTontineDto,
    creatorId: string,
  ): Promise<Tontine> {
    const invite_code = await this.generateUniqueInviteCode();
    const { amount_per_member, ...fields } = createTontineDto;
    const tontine = this.tontineRepository.create({
      ...fields,
      contribution_minor: toMinor(amount_per_member),
      grace_days: createTontineDto.grace_days ?? MAX_GRACE_DAYS,
      creator_id: creatorId,
      invite_code,
      invite_code_expires_at: this.computeInviteExpiry(),
    });

    const savedTontine = await this.tontineRepository.save(tontine);
    savedTontine.computeAmount();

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
    // LIK-XXXX-XXXX : 8 caractères parmi 32 (sans 0/O ni 1/I, faciles à
    // confondre), soit 32^8 ≈ 1 100 milliards de codes. Essayer au hasard ne
    // mène à rien, d'autant que les essais sont limités par compte.
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += INVITE_ALPHABET.charAt(randomInt(INVITE_ALPHABET.length));
    }
    return `LIK-${code.slice(0, 4)}-${code.slice(4)}`;
  }

  // Regénère tant que le code tombe sur une collision en base : un code
  // d'invitation doit être unique sans exception.
  private async generateUniqueInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = this.generateInviteCode();
      const existing = await this.tontineRepository.findOne({
        where: { invite_code: code },
      });
      if (!existing) return code;
    }
    throw new BadRequestException(
      "Impossible de générer un code d'invitation unique, réessayez.",
    );
  }

  private computeInviteExpiry(): Date {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + INVITE_CODE_TTL_DAYS);
    return expiry;
  }

  /**
   * Aperçu minimal d'une tontine à partir de son code d'invitation, pour que
   * l'utilisateur puisse confirmer en connaissance de cause avant de
   * rejoindre (nom, montant, fréquence) sans exposer les données sensibles
   * (membres, transactions) à un non-membre.
   */
  async previewByCode(
    inviteCode: string,
  ): Promise<Partial<Tontine> & { member_count: number }> {
    const tontine = await this.findByInviteCode(inviteCode);
    const member_count = await this.membershipRepository.count({
      where: { tontine_id: tontine.id },
    });
    return {
      id: tontine.id,
      name: tontine.name,
      amount_per_member: tontine.amount_per_member,
      currency: tontine.currency,
      frequency: tontine.frequency,
      status: tontine.status,
      member_count,
    };
  }

  /**
   * Régénère le code d'invitation (et sa date d'expiration) d'une tontine.
   * L'ancien code/QR/lien partagé devient immédiatement invalide.
   */
  async regenerateInviteCode(
    tontineId: string,
    requesterId: string,
  ): Promise<Tontine> {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }
    const adminMembership = await this.membershipRepository.findOne({
      where: {
        tontine_id: tontineId,
        user_id: requesterId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!adminMembership) {
      throw new ForbiddenException(
        "Seul l'administrateur peut régénérer le code d'invitation",
      );
    }

    tontine.invite_code = await this.generateUniqueInviteCode();
    tontine.invite_code_expires_at = this.computeInviteExpiry();
    return this.tontineRepository.save(tontine);
  }

  private async findByInviteCode(inviteCode: string): Promise<Tontine> {
    const tontine = await this.tontineRepository.findOne({
      where: { invite_code: normalizeInviteCode(inviteCode) },
    });
    if (!tontine) {
      throw new NotFoundException('Tontine non trouvée avec ce code');
    }
    if (
      tontine.invite_code_expires_at &&
      new Date(tontine.invite_code_expires_at) < new Date()
    ) {
      throw new BadRequestException(
        "Ce code d'invitation a expiré. Demandez-en un nouveau à l'administrateur du groupe.",
      );
    }
    return tontine;
  }

  /**
   * Demande d'adhésion avec un code d'invitation. Le code ne fait plus entrer
   * directement : l'administrateur accepte ou refuse (le code peut circuler
   * au-delà du groupe). Sans effet pour un membre ou une demande déjà en cours.
   */
  async requestJoin(inviteCode: string, userId: string) {
    // Uniquement par code d'invitation : accepter aussi l'identifiant
    // interne de la tontine contournait le code et son expiration (C10).
    const tontine = await this.findByInviteCode(inviteCode);
    const base = { tontine_id: tontine.id, tontine_name: tontine.name };

    // Déjà membre : rien à faire (avant le contrôle de statut, rejoindre deux
    // fois reste sans effet même une fois la tontine démarrée).
    const alreadyMember = await this.membershipRepository.exists({
      where: { tontine_id: tontine.id, user_id: userId },
    });
    if (alreadyMember) return { ...base, status: 'MEMBER' as const };

    // Une fois la rotation démarrée, le nombre de cotisants attendus et
    // l'ordre de passage sont fixés : plus personne ne peut rejoindre (C10).
    if (tontine.status !== TontineStatus.PENDING) {
      throw new BadRequestException(
        "Cette tontine a déjà démarré : il n'est plus possible de la rejoindre.",
      );
    }

    const pending = await this.joinRequestRepository.findOne({
      where: {
        tontine_id: tontine.id,
        user_id: userId,
        status: JoinRequestStatus.PENDING,
      },
    });
    if (pending) {
      return { ...base, status: 'PENDING' as const, request_id: pending.id };
    }

    const request = await this.joinRequestRepository.save(
      this.joinRequestRepository.create({
        tontine_id: tontine.id,
        user_id: userId,
      }),
    );
    const name = (await this.notifications.names([userId])).get(userId);
    await this.notifications.notify({
      userIds: await this.notifications.adminsOf(tontine.id),
      type: NotificationType.JOIN_REQUESTED,
      tontineId: tontine.id,
      title: `Demande d’adhésion · ${tontine.name}`,
      body: `${name} demande à rejoindre la tontine. Acceptez ou refusez dans l’app.`,
    });
    return { ...base, status: 'PENDING' as const, request_id: request.id };
  }

  /** Demandes en attente d'une tontine, pour son administrateur. */
  async listJoinRequests(tontineId: string, adminId: string) {
    await this.assertAdmin(tontineId, adminId);
    const requests = await this.joinRequestRepository.find({
      where: { tontine_id: tontineId, status: JoinRequestStatus.PENDING },
      relations: ['user'],
      order: { created_at: 'ASC' },
    });
    const reliability = await this.reliability.forUsers(
      requests.map((r) => r.user_id),
    );
    return requests.map((r) => ({
      id: r.id,
      created_at: r.created_at,
      user: {
        id: r.user_id,
        full_name: r.user?.full_name ?? null,
        reliability: reliability.get(r.user_id),
      },
    }));
  }

  /** Mes demandes en attente, pour les afficher sur l'accueil. */
  async myJoinRequests(userId: string) {
    const requests = await this.joinRequestRepository.find({
      where: { user_id: userId, status: JoinRequestStatus.PENDING },
      relations: ['tontine'],
      order: { created_at: 'DESC' },
    });
    return requests.map((r) => ({
      id: r.id,
      created_at: r.created_at,
      tontine: {
        id: r.tontine_id,
        name: r.tontine?.name ?? null,
        amount_per_member: r.tontine?.amount_per_member ?? null,
        currency: r.tontine?.currency ?? null,
      },
    }));
  }

  async decideJoinRequest(requestId: string, adminId: string, accept: boolean) {
    const request = await this.joinRequestRepository.findOne({
      where: { id: requestId },
      relations: ['tontine'],
    });
    if (!request) throw new NotFoundException('Demande introuvable');
    await this.assertAdmin(request.tontine_id, adminId);
    if (request.status !== JoinRequestStatus.PENDING) {
      throw new BadRequestException('Cette demande a déjà été traitée');
    }
    if (accept && request.tontine.status !== TontineStatus.PENDING) {
      throw new BadRequestException(
        "Cette tontine a déjà démarré : il n'est plus possible de la rejoindre.",
      );
    }

    // Décision atomique : deux clics simultanés n'ajoutent pas deux fois.
    const result = await this.joinRequestRepository.update(
      { id: requestId, status: JoinRequestStatus.PENDING },
      {
        status: accept
          ? JoinRequestStatus.ACCEPTED
          : JoinRequestStatus.DECLINED,
        decided_by: adminId,
        decided_at: new Date(),
      },
    );
    if (!result.affected) {
      throw new BadRequestException('Cette demande a déjà été traitée');
    }

    const tontine = request.tontine;
    if (accept) {
      await this.addMember(tontine, request.user_id);
    }
    await this.notifications.notify({
      userIds: [request.user_id],
      type: accept
        ? NotificationType.JOIN_ACCEPTED
        : NotificationType.JOIN_DECLINED,
      tontineId: accept ? tontine.id : undefined,
      title: accept
        ? `Bienvenue · ${tontine.name}`
        : `Demande refusée · ${tontine.name}`,
      body: accept
        ? 'L’administrateur a accepté votre demande : vous faites partie de la tontine.'
        : 'L’administrateur n’a pas accepté votre demande d’adhésion.',
    });
    return { id: requestId, status: accept ? 'ACCEPTED' : 'DECLINED' };
  }

  /** Au démarrage, les demandes sans réponse ne peuvent plus aboutir. */
  async expireJoinRequests(tontineId: string) {
    await this.joinRequestRepository.update(
      { tontine_id: tontineId, status: JoinRequestStatus.PENDING },
      { status: JoinRequestStatus.EXPIRED, decided_at: new Date() },
    );
  }

  private async assertAdmin(tontineId: string, userId: string) {
    const isAdmin = await this.membershipRepository.exists({
      where: {
        tontine_id: tontineId,
        user_id: userId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!isAdmin) {
      throw new ForbiddenException(
        "Seul l'administrateur de la tontine peut traiter les demandes d'adhésion",
      );
    }
  }

  private async addMember(
    tontine: Tontine,
    userId: string,
  ): Promise<Membership> {
    const tontineId = tontine.id;
    const existing = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (existing) return existing;

    // Position suivante = MAX(position)+1 plutôt qu'un simple COUNT : si un
    // membre a été retiré entre-temps, un COUNT peut retomber sur une
    // position déjà attribuée à un membre restant (numéro en doublon).
    const maxPositionRow = await this.membershipRepository
      .createQueryBuilder('m')
      .select('MAX(m.position)', 'max')
      .where('m.tontine_id = :tontineId', { tontineId })
      .getRawOne();
    const nextPosition = (Number(maxPositionRow?.max) || 0) + 1;

    const saved = await this.membershipRepository.save(
      this.membershipRepository.create({
        tontine_id: tontineId,
        user_id: userId,
        role: MembershipRole.MEMBER,
        position: nextPosition,
      }),
    );
    await this.activity.record(tontineId, userId, ActivityType.MEMBER_JOINED);
    return saved;
  }

  async findAll(
    userId: string,
    options: {
      page?: number;
      limit?: number;
      status?: string[];
      search?: string;
      year?: number;
    } = {},
  ): Promise<{
    data: Tontine[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = options.page && options.page > 0 ? options.page : 1;
    const limit =
      options.limit && options.limit > 0 ? Math.min(options.limit, 100) : 100;

    const validStatuses = (options.status ?? []).filter(
      (s): s is TontineStatus =>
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
      qb.andWhere('tontine.name ILIKE :search', {
        search: `%${options.search}%`,
      });
    }
    if (options.year) {
      qb.andWhere('EXTRACT(YEAR FROM tontine.created_at) = :year', {
        year: options.year,
      });
    }

    qb.orderBy('tontine.created_at', 'DESC');

    const total = await qb.getCount();
    const memberships = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    // Récupérer les cycles et le nombre de membres pour chaque tontine
    const data = await Promise.all(
      memberships.map(async (m) => {
        const tontine = m.tontine as any;
        const [cycles, members] = await Promise.all([
          this.cycleRepository.find({
            where: { tontine_id: tontine.id },
            relations: ['beneficiary'],
            order: { start_date: 'ASC' },
          }),
          this.membershipRepository.find({
            where: { tontine_id: tontine.id },
            select: { user_id: true, role: true },
          }),
        ]);
        // Assigner le numéro à chaque cycle
        cycles.forEach((cycle: Cycle, index: number) => {
          (cycle as any).number = index + 1;
        });
        tontine.cycles = cycles;
        tontine.member_count = members.length;
        tontine.my_turn = await this.myTurn(tontine, cycles, members, userId);
        return tontine;
      }),
    );

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /**
   * Où en est l'utilisateur dans le tour en cours d'une tontine : ce qu'il
   * doit verser ou recevoir, l'état de sa déclaration et ce qui attend sa
   * décision. Null si aucun tour n'est ouvert. Mêmes règles que le tableau
   * du tour : la déclaration en cours est la plus récente non refusée,
   * sinon le dernier refus ; la cagnotte vaut cotisation × (membres − 1).
   */
  private async myTurn(
    tontine: Tontine,
    cycles: Cycle[],
    members: Pick<Membership, 'user_id' | 'role'>[],
    userId: string,
  ) {
    const index = cycles.findIndex(
      (c) =>
        !c.closed_at &&
        (c.status === CycleStatus.ACTIVE || c.status === CycleStatus.DELAYED),
    );
    if (index < 0) return null;
    const cycle = cycles[index];
    const declarations = await this.declarationRepository.find({
      where: { cycle_id: cycle.id },
      select: { id: true, user_id: true, status: true, created_at: true },
      order: { created_at: 'DESC' },
    });
    const roleOf = new Map(members.map((m) => [m.user_id, m.role]));
    const currentOf = (memberId: string) => {
      const own = declarations.filter((d) => d.user_id === memberId);
      return (
        own.find((d) => d.status !== DeclarationStatus.REFUSED) ??
        own[0] ??
        null
      );
    };
    const contributors = members.filter(
      (m) => m.user_id !== cycle.beneficiary_id,
    );
    const currents = contributors.map((m) => currentOf(m.user_id));
    const validated = currents.filter(
      (d) => d?.status === DeclarationStatus.VALIDATED,
    ).length;
    const isBeneficiary = cycle.beneficiary_id === userId;
    const iAmAdmin = roleOf.get(userId) === MembershipRole.ADMIN;
    // Ce qui attend ma décision : comme la file « à valider ».
    const pendingReview = currents.filter(
      (d) =>
        d &&
        d.user_id !== userId &&
        ((d.status === DeclarationStatus.DECLARED &&
          (roleOf.get(d.user_id) === MembershipRole.ADMIN
            ? isBeneficiary
            : iAmAdmin)) ||
          (d.status === DeclarationStatus.DISPUTED && iAmAdmin)),
    ).length;

    return {
      cycle_id: cycle.id,
      number: index + 1,
      role: isBeneficiary ? 'BENEFICIARY' : 'PAYER',
      due_at: cycle.due_at,
      grace_until: cycle.grace_until,
      amount: fromMinor(tontine.contribution_minor),
      pot: fromMinor(tontine.contribution_minor * contributors.length),
      my_status: isBeneficiary ? null : (currentOf(userId)?.status ?? null),
      validated,
      expected: contributors.length,
      receipt_confirmed: !!cycle.receipt_confirmed_at,
      pending_review: pendingReview,
    };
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

    // Ponctualité de chaque membre, visible par tout le groupe.
    const reliability = await this.reliability.forUsers(
      memberships.map((m) => m.user_id),
    );
    for (const m of memberships) {
      if (m.user)
        Object.assign(m.user, { reliability: reliability.get(m.user_id) });
    }
    (tontine as any).members = memberships;

    // Récupérer les cycles avec bénéficiaire, dans l'ordre où ils ont commencé
    const cycles = await this.cycleRepository.find({
      where: { tontine_id: id },
      relations: ['beneficiary'],
      order: { created_at: 'ASC' },
    });

    // Ordre de passage : tours passés, en cours et à venir.
    (tontine as any).rotation = computeRotation(
      memberships,
      cycles,
      tontine.selection_method,
    );

    // AJOUT : Calculer les numéros dynamiquement
    cycles.forEach((cycle, index) => {
      (cycle as any).number = index + 1;
    });

    (tontine as any).cycles = cycles;

    return tontine;
  }

  async update(
    id: string,
    userId: string,
    updateData: UpdateTontineDto,
  ): Promise<Tontine> {
    const tontine = await this.findOne(id, userId);

    // Vérifier si l'utilisateur est l'admin
    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: id, user_id: userId, role: MembershipRole.ADMIN },
    });

    if (!membership) {
      throw new ForbiddenException(
        "Seul l'administrateur peut modifier la tontine",
      );
    }
    // Une tontine terminée est une archive : son nom et sa description
    // figurent dans l'historique et les relevés des membres.
    if (tontine.status === TontineStatus.COMPLETED) {
      throw new BadRequestException(
        'Cette tontine est terminée : ses informations ne se modifient plus.',
      );
    }

    // Liste blanche explicite : on ne recopie jamais updateData tel quel sur
    // l'entité (mass assignment), et le montant/la devise/la fréquence sont
    // figés une fois la tontine démarrée (les cotisations déjà en cours
    // reposent dessus).
    const editableFields: Array<keyof CreateTontineDto> = [
      'name',
      'description',
    ];
    const lockedOnceStarted: Array<keyof CreateTontineDto> = [
      'amount_per_member',
      'currency',
      'frequency',
      'selection_method',
      'timezone',
      'grace_days',
    ];

    for (const field of lockedOnceStarted) {
      if (updateData[field] === undefined) continue;
      if (tontine.status !== TontineStatus.PENDING) {
        throw new BadRequestException(
          'Le montant, la devise, la fréquence, le mode de sélection, le fuseau horaire et le délai de grâce ne peuvent plus être modifiés une fois la tontine démarrée',
        );
      }
      if (field === 'amount_per_member') {
        tontine.contribution_minor = toMinor(updateData.amount_per_member!);
      } else {
        (tontine as any)[field] = updateData[field];
      }
    }

    for (const field of editableFields) {
      if (updateData[field] !== undefined) {
        (tontine as any)[field] = updateData[field];
      }
    }

    const saved = await this.tontineRepository.save(tontine);
    saved.computeAmount();
    return saved;
  }

  /**
   * L'administrateur confie son rôle à un autre membre, en attente comme en
   * cours de tontine (absence, départ, changement d'organisateur).
   *
   * Les deux membres échangent aussi leur place dans l'ordre fixe : le nouvel
   * administrateur prend la place réservée à l'administrateur (dernier tour),
   * l'ancien reprend celle du nouveau. Les autres membres gardent la leur.
   * Le nouvel administrateur ne peut plus participer à un échange de tours :
   * ses échanges en cours sont annulés. Les validations en attente suivent le
   * rôle : il les reprend là où l'ancien administrateur les a laissées.
   */
  async transferAdmin(
    tontineId: string,
    adminId: string,
    targetUserId: string,
  ): Promise<{ admin_id: string }> {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) throw new NotFoundException('Tontine introuvable');
    if (
      ![TontineStatus.PENDING, TontineStatus.ACTIVE].includes(tontine.status)
    ) {
      throw new BadRequestException(
        'Cette tontine est terminée : son administration ne peut plus changer.',
      );
    }
    const memberships = await this.membershipRepository.find({
      where: { tontine_id: tontineId, user_id: In([adminId, targetUserId]) },
    });
    const current = memberships.find((m) => m.user_id === adminId);
    if (!current || current.role !== MembershipRole.ADMIN) {
      throw new ForbiddenException(
        "Seul l'administrateur peut transmettre son rôle.",
      );
    }
    if (targetUserId === adminId) {
      throw new BadRequestException('Vous êtes déjà administrateur.');
    }
    const next = memberships.find((m) => m.user_id === targetUserId);
    if (!next) {
      throw new NotFoundException(
        'Ce membre ne fait pas partie de la tontine.',
      );
    }

    await this.cancelOpenSwaps(tontineId, targetUserId);
    await this.tontineRepository.manager.transaction(async (tx) => {
      await tx.update(
        Membership,
        { id: current.id },
        { role: MembershipRole.MEMBER, position: next.position },
      );
      await tx.update(
        Membership,
        { id: next.id },
        { role: MembershipRole.ADMIN, position: current.position },
      );
      await tx.update(Tontine, { id: tontineId }, { creator_id: targetUserId });
    });

    await this.activity.record(
      tontineId,
      adminId,
      ActivityType.ADMIN_TRANSFERRED,
      { member_id: targetUserId },
    );
    const others = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
      select: ['user_id'],
    });
    await this.notifications.notify({
      userIds: [targetUserId],
      type: NotificationType.ADMIN_TRANSFERRED,
      tontineId,
      title: `Vous administrez ${tontine.name}`,
      body: 'Vous validez désormais les versements et gérez les membres de la tontine.',
    });
    await this.notifications.notify({
      userIds: others
        .map((m) => m.user_id)
        .filter((id) => id !== targetUserId && id !== adminId),
      type: NotificationType.ADMIN_TRANSFERRED,
      tontineId,
      title: `Nouvel administrateur · ${tontine.name}`,
      body: "L'administration de la tontine a été confiée à un autre membre.",
    });
    return { admin_id: targetUserId };
  }

  /**
   * L'administrateur fixe l'ordre de passage avant le démarrage, en ordre
   * fixe : la liste doit contenir chacun des autres membres une fois. Il
   * garde le dernier tour, comme toujours en ordre fixe : celui qui organise
   * reçoit après tout le monde. Renvoie le nouvel ordre de passage.
   */
  async setOrder(tontineId: string, adminId: string, userIds: string[]) {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) throw new NotFoundException('Tontine introuvable');
    const memberships = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
    });
    const admin = memberships.find((m) => m.user_id === adminId);
    if (!admin || admin.role !== MembershipRole.ADMIN) {
      throw new ForbiddenException(
        "Seul l'administrateur organise l'ordre de passage.",
      );
    }
    if (tontine.status !== TontineStatus.PENDING) {
      throw new BadRequestException(
        "L'ordre de passage ne se change plus une fois la tontine démarrée ; deux membres peuvent encore échanger leurs tours.",
      );
    }
    if (tontine.selection_method !== SelectionMethod.FIXED) {
      throw new BadRequestException(
        "Cette tontine tire ses bénéficiaires au sort : il n'y a pas d'ordre à organiser.",
      );
    }
    const others = memberships.filter((m) => m.role !== MembershipRole.ADMIN);
    const byUser = new Map(others.map((m) => [m.user_id, m]));
    if (
      userIds.length !== others.length ||
      userIds.some((id) => !byUser.has(id))
    ) {
      throw new BadRequestException(
        "La liste doit contenir chacun des membres une fois, sans l'administrateur.",
      );
    }

    await this.tontineRepository.manager.transaction(async (tx) => {
      for (const [index, userId] of userIds.entries()) {
        await tx.update(
          Membership,
          { id: byUser.get(userId)!.id },
          { position: index + 1 },
        );
      }
      await tx.update(
        Membership,
        { id: admin.id },
        { position: userIds.length + 1 },
      );
    });
    // Une demande d'échange en attente portait sur l'ancien ordre.
    await this.swapRepository.update(
      {
        tontine_id: tontineId,
        status: In([SwapStatus.PENDING_TARGET, SwapStatus.PENDING_ADMIN]),
      },
      { status: SwapStatus.CANCELLED },
    );

    const updated = await this.membershipRepository.find({
      where: { tontine_id: tontineId },
    });
    return { rotation: computeRotation(updated, [], tontine.selection_method) };
  }

  async removeMember(
    tontineId: string,
    adminId: string,
    memberId: string,
  ): Promise<void> {
    // Vérifier si adminId est bien admin
    const adminMembership = await this.membershipRepository.findOne({
      where: {
        tontine_id: tontineId,
        user_id: adminId,
        role: MembershipRole.ADMIN,
      },
    });

    if (!adminMembership) {
      throw new NotFoundException('Only admin can remove members');
    }

    // On ne peut pas se supprimer soi-même si on est admin
    if (adminId === memberId) {
      throw new NotFoundException('Admin cannot remove themselves');
    }
    const cycles = await this.cycleRepository.find({
      where: { tontine_id: tontineId },
    });
    if (cycles.some((c) => c.status === CycleStatus.PAID)) {
      throw new BadRequestException(
        'Impossible de retirer un membre après la validation du premier cycle.',
      );
    }

    const memberMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: memberId },
    });

    if (!memberMembership) {
      throw new NotFoundException('Member not found');
    }

    await this.cancelOpenSwaps(tontineId, memberMembership.user_id);
    await this.membershipRepository.remove(memberMembership);
    const remaining = await this.membershipRepository.count({
      where: { tontine_id: tontineId },
    });
    if (remaining < 2) {
      const tontine = await this.tontineRepository.findOne({
        where: { id: tontineId },
      });
      if (tontine && tontine.status === TontineStatus.ACTIVE) {
        tontine.status = TontineStatus.PENDING;
        await this.tontineRepository.save(tontine);
      }
    }
  }

  /**
   * Permet à un membre (non-admin) de quitter une tontine de son propre
   * chef. Autorisé avant le démarrage (PENDING), ou en cours de rotation à
   * condition de ne rien devoir sur le cycle en cours (déjà cotisé, et pas
   * bénéficiaire du cycle actif) — jamais en pleine dette envers le groupe.
   */
  async leave(tontineId: string, userId: string): Promise<void> {
    const tontine = await this.tontineRepository.findOne({
      where: { id: tontineId },
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (!membership) {
      throw new NotFoundException("Vous n'êtes pas membre de cette tontine");
    }
    if (membership.role === MembershipRole.ADMIN) {
      throw new BadRequestException(
        "L'administrateur ne peut pas quitter sa propre tontine. Clôturez-la si besoin.",
      );
    }

    if (tontine.status === TontineStatus.ACTIVE) {
      // Qui a déjà reçu la cagnotte doit encore sa cotisation à chacun des
      // tours suivants : partir maintenant reviendrait à garder l'argent des
      // autres sans le rendre.
      const alreadyReceived = await this.cycleRepository.exists({
        where: {
          tontine_id: tontineId,
          beneficiary_id: userId,
          closed_at: Not(IsNull()),
        },
      });
      if (alreadyReceived) {
        throw new BadRequestException(
          'Vous avez déjà reçu la cagnotte : vous restez dans la tontine jusqu’au dernier tour pour verser votre part aux autres membres.',
        );
      }

      const activeCycle = await this.cycleRepository.findOne({
        where: {
          tontine_id: tontineId,
          status: In([CycleStatus.ACTIVE, CycleStatus.DELAYED]),
        },
      });
      if (activeCycle) {
        if (activeCycle.beneficiary_id === userId) {
          throw new BadRequestException(
            'Impossible de quitter pendant que vous êtes le bénéficiaire du cycle en cours.',
          );
        }
        const paid = await this.declarationRepository.exists({
          where: {
            cycle_id: activeCycle.id,
            user_id: userId,
            status: DeclarationStatus.VALIDATED,
          },
        });
        if (!paid) {
          throw new BadRequestException(
            'Votre versement du tour en cours doit être validé avant de pouvoir quitter la tontine.',
          );
        }
      }

      const remaining = await this.membershipRepository.count({
        where: { tontine_id: tontineId },
      });
      if (remaining - 1 < 2) {
        throw new BadRequestException(
          'Impossible de quitter : il ne resterait plus assez de membres pour continuer la tontine.',
        );
      }
    }

    await this.cancelOpenSwaps(tontineId, userId);
    await this.membershipRepository.remove(membership);
    await this.activity.record(tontineId, userId, ActivityType.MEMBER_LEFT);
  }

  async delete(id: string, userId: string): Promise<void> {
    this.logger.log(`Tentative suppression tontine: ${id}`);
    const tontine = await this.tontineRepository.findOne({ where: { id } });
    if (!tontine) throw new NotFoundException('Tontine not found');
    if (tontine.creator_id !== userId)
      throw new NotFoundException('Seul le créateur peut supprimer');

    const cycles = await this.cycleRepository.find({
      where: { tontine_id: id },
    });
    const cycleIds = cycles.map((c) => c.id);

    // Historique immuable : une tontine dont un versement a déjà été validé
    // (déclaration ou ancienne transaction) ne peut plus être supprimée.
    const validated = await this.declarationRepository.exists({
      where: { tontine_id: id, status: DeclarationStatus.VALIDATED },
    });
    if (validated) {
      throw new BadRequestException(
        'Impossible de supprimer une tontine ayant des versements validés (historique immuable)',
      );
    }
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

    // Fichiers des preuves à retirer du stockage une fois la base nettoyée.
    const proofPaths = (
      await this.proofRepository
        .createQueryBuilder('p')
        .innerJoin('p.declaration', 'd')
        .select('p.storage_path', 'path')
        .where('d.tontine_id = :id', { id })
        .getRawMany<{ path: string }>()
    ).map((r) => r.path);

    try {
      // Messages et preuves partent avec les déclarations (ON DELETE CASCADE).
      await this.declarationRepository.delete({ tontine_id: id });
      await this.activityRepository.delete({ tontine_id: id });
      await this.swapRepository.delete({ tontine_id: id });
      for (const cycle of cycles) {
        await this.transactionRepository.delete({ cycle_id: cycle.id });
      }
      if (cycles.length > 0) await this.cycleRepository.remove(cycles);
      await this.membershipRepository.delete({ tontine_id: id });
      await this.tontineRepository.remove(tontine);
      this.logger.log(`Tontine ${id} supprimée`);
    } catch (e) {
      this.logger.error(`Erreur delete tontine ${id}`, e);
      throw new BadRequestException(
        'Erreur lors de la suppression de la tontine',
      );
    }
    if (proofPaths.length > 0) {
      await this.storage
        .remove(Bucket.PROOFS, proofPaths)
        .catch(() =>
          this.logger.warn(
            `${proofPaths.length} preuve(s) de la tontine ${id} à supprimer manuellement`,
          ),
        );
    }
  }
}
