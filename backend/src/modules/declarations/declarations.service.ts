import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DateTime } from 'luxon';
import { In, IsNull, Repository } from 'typeorm';
import { ActivityType } from '../../common/entities/activity-event.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { DeclarationComment } from '../../common/entities/declaration-comment.entity';
import {
  Declaration,
  DeclarationStatus,
} from '../../common/entities/declaration.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { fromMinor } from '../../common/money';
import { ActivityService } from '../activity/activity.service';
import { CyclesService } from '../cycles/cycles.service';
import { localDate } from '../cycles/schedule';
import { ProofsService } from './proofs.service';
import { ReliabilityService } from '../reliability/reliability.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../../common/entities/notification.entity';
import { money } from '../notifications/texts';
import {
  CreateDeclarationDto,
  UpdateDeclarationDto,
} from './dto/declaration.dto';

/** Qui valide une déclaration : l'admin, ou le bénéficiaire quand l'admin verse. */
export type Validator = 'ADMIN' | 'BENEFICIARY';

/** Tours sur lesquels on peut encore déclarer, valider ou contester. */
const OPEN_CYCLE_STATUSES = [CycleStatus.ACTIVE, CycleStatus.DELAYED];

/** Une date de paiement ne peut pas remonter à plus de 90 jours avant le tour. */
const MAX_DAYS_BEFORE_START = 90;

const PG_UNIQUE_VIOLATION = '23505';

interface CycleContext {
  cycle: Cycle;
  membership: Membership;
  memberships: Membership[];
}

@Injectable()
export class DeclarationsService {
  constructor(
    @InjectRepository(Declaration)
    private readonly declarations: Repository<Declaration>,
    @InjectRepository(DeclarationComment)
    private readonly comments: Repository<DeclarationComment>,
    @InjectRepository(Cycle)
    private readonly cycles: Repository<Cycle>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    private readonly activity: ActivityService,
    private readonly cyclesService: CyclesService,
    private readonly proofsService: ProofsService,
    private readonly reliability: ReliabilityService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------------
  // Déclarer
  // ------------------------------------------------------------------

  async create(cycleId: string, userId: string, dto: CreateDeclarationDto) {
    const { cycle, membership } = await this.loadCycle(cycleId, userId);
    this.assertOpen(cycle);
    if (cycle.beneficiary_id === userId) {
      throw new BadRequestException(
        'Le bénéficiaire ne cotise pas pour son propre tour',
      );
    }
    if (!membership.is_active) {
      throw new ForbiddenException('Votre adhésion est inactive');
    }
    this.assertPaidOn(dto.paid_on, cycle);

    const existing = await this.declarations.findOne({
      where: {
        cycle_id: cycle.id,
        user_id: userId,
        status: In([
          DeclarationStatus.DECLARED,
          DeclarationStatus.NEEDS_INFO,
          DeclarationStatus.VALIDATED,
          DeclarationStatus.DISPUTED,
        ]),
      },
    });
    if (existing) {
      throw new ConflictException(
        'Vous avez déjà une déclaration en cours pour ce tour',
      );
    }

    const declaration = this.declarations.create({
      cycle_id: cycle.id,
      tontine_id: cycle.tontine_id,
      user_id: userId,
      amount_minor: cycle.tontine.contribution_minor,
      currency: cycle.tontine.currency,
      method: dto.method,
      reference: dto.reference || null,
      paid_on: dto.paid_on,
      note: dto.note || null,
      status: DeclarationStatus.DECLARED,
    });
    try {
      await this.declarations.save(declaration);
    } catch (error) {
      if ((error as { code?: string }).code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(
          'Vous avez déjà une déclaration en cours pour ce tour',
        );
      }
      throw error;
    }
    declaration.computeAmount();

    await this.notifyValidators(
      declaration,
      cycle,
      `Versement à valider · ${cycle.tontine.name}`,
      `${membership.user?.full_name ?? 'Un membre'} a déclaré ${money(declaration.amount, declaration.currency)} pour le tour de ${cycle.beneficiary?.full_name ?? 'ce tour'}.`,
    );
    await this.activity.record(
      cycle.tontine_id,
      userId,
      ActivityType.DECLARATION_SUBMITTED,
      {
        declaration_id: declaration.id,
        cycle_id: cycle.id,
        amount: declaration.amount,
        currency: declaration.currency,
      },
    );
    return this.view(declaration);
  }

  /** Le membre corrige ou complète sa déclaration tant qu'elle n'est pas validée. */
  async update(id: string, userId: string, dto: UpdateDeclarationDto) {
    const declaration = await this.findDeclaration(id);
    if (declaration.user_id !== userId) {
      throw new ForbiddenException(
        'Seul l’auteur peut modifier sa déclaration',
      );
    }
    const cycle = await this.cycleWithTontine(declaration.cycle_id);
    this.assertOpen(cycle);
    if (dto.paid_on) this.assertPaidOn(dto.paid_on, cycle);

    const changes: Partial<Declaration> = {
      status: DeclarationStatus.DECLARED,
      ...(dto.method ? { method: dto.method } : {}),
      ...(dto.reference !== undefined
        ? { reference: dto.reference || null }
        : {}),
      ...(dto.paid_on ? { paid_on: dto.paid_on } : {}),
      ...(dto.note !== undefined ? { note: dto.note || null } : {}),
    };
    await this.transition(
      declaration,
      [DeclarationStatus.DECLARED, DeclarationStatus.NEEDS_INFO],
      changes,
      'Cette déclaration ne peut plus être modifiée',
    );
    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.DECLARATION_UPDATED,
      { declaration_id: id, cycle_id: declaration.cycle_id },
    );
    const author = (await this.notifications.names([userId])).get(userId);
    await this.notifyValidators(
      declaration,
      cycle,
      `Déclaration complétée · ${cycle.tontine.name}`,
      `${author} a complété sa déclaration : elle attend votre décision.`,
    );
    return this.view(await this.findDeclaration(id));
  }

  // ------------------------------------------------------------------
  // Valider, refuser, demander une précision, contester
  // ------------------------------------------------------------------

  async validate(id: string, userId: string) {
    const { declaration, cycle } = await this.loadForReview(id, userId);
    const deadline = cycle.grace_until ?? cycle.due_at;
    const onTime = deadline
      ? declaration.paid_on <= localDate(deadline, cycle.tontine.timezone)
      : true;

    await this.transition(
      declaration,
      this.reviewableStatuses(declaration),
      {
        status: DeclarationStatus.VALIDATED,
        reviewed_by: userId,
        reviewed_at: new Date(),
        review_reason: null,
        on_time: onTime,
      },
      'Cette déclaration ne peut pas être validée dans son état actuel',
    );
    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.DECLARATION_VALIDATED,
      {
        declaration_id: id,
        cycle_id: cycle.id,
        member_id: declaration.user_id,
        on_time: onTime,
      },
    );
    await this.notifyDeclarant(
      declaration,
      cycle,
      NotificationType.DECLARATION_VALIDATED,
      `Versement validé · ${cycle.tontine.name}`,
      `Votre versement de ${money(fromMinor(declaration.amount_minor), declaration.currency)} est validé.`,
    );
    await this.notifyIfComplete(cycle);
    return this.view(await this.findDeclaration(id));
  }

  async refuse(id: string, userId: string, reason: string) {
    const { declaration, cycle } = await this.loadForReview(id, userId);
    await this.transition(
      declaration,
      this.reviewableStatuses(declaration),
      {
        status: DeclarationStatus.REFUSED,
        reviewed_by: userId,
        reviewed_at: new Date(),
        review_reason: reason,
        on_time: null,
      },
      'Cette déclaration ne peut pas être refusée dans son état actuel',
    );
    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.DECLARATION_REFUSED,
      {
        declaration_id: id,
        cycle_id: cycle.id,
        member_id: declaration.user_id,
      },
    );
    await this.notifyDeclarant(
      declaration,
      cycle,
      NotificationType.DECLARATION_REFUSED,
      `Déclaration refusée · ${cycle.tontine.name}`,
      `Motif : ${reason}. Vous pouvez déclarer à nouveau votre versement.`,
    );
    return this.view(await this.findDeclaration(id));
  }

  async requestInfo(id: string, userId: string, reason: string) {
    const { declaration, cycle } = await this.loadForReview(id, userId);
    await this.transition(
      declaration,
      [DeclarationStatus.DECLARED],
      {
        status: DeclarationStatus.NEEDS_INFO,
        reviewed_by: userId,
        reviewed_at: new Date(),
        review_reason: reason,
      },
      'Une précision ne peut être demandée que sur une déclaration en attente',
    );
    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.INFO_REQUESTED,
      {
        declaration_id: id,
        cycle_id: cycle.id,
        member_id: declaration.user_id,
      },
    );
    await this.notifyDeclarant(
      declaration,
      cycle,
      NotificationType.INFO_REQUESTED,
      `Précision demandée · ${cycle.tontine.name}`,
      `${reason}. Complétez votre déclaration dans l'app.`,
    );
    return this.view(await this.findDeclaration(id));
  }

  /**
   * Le bénéficiaire signale qu'un versement validé ne lui est pas parvenu.
   * L'administrateur tranche ensuite (valider à nouveau ou refuser).
   */
  async dispute(id: string, userId: string, reason: string) {
    const declaration = await this.findDeclaration(id);
    const cycle = await this.cycleWithTontine(declaration.cycle_id);
    this.assertOpen(cycle);
    if (cycle.beneficiary_id !== userId) {
      throw new ForbiddenException(
        'Seul le bénéficiaire du tour peut contester un versement',
      );
    }
    if (cycle.receipt_confirmed_at) {
      throw new BadRequestException('La réception a déjà été confirmée');
    }
    const declarant = await this.memberships.findOne({
      where: { tontine_id: cycle.tontine_id, user_id: declaration.user_id },
    });
    if (declarant?.role === MembershipRole.ADMIN) {
      // Le bénéficiaire a validé lui-même ce versement : il ne le conteste pas.
      throw new BadRequestException(
        'Vous avez validé ce versement vous-même ; il ne peut pas être contesté',
      );
    }
    await this.transition(
      declaration,
      [DeclarationStatus.VALIDATED],
      { status: DeclarationStatus.DISPUTED, review_reason: reason },
      'Seul un versement validé peut être contesté',
    );
    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.DECLARATION_DISPUTED,
      {
        declaration_id: id,
        cycle_id: cycle.id,
        member_id: declaration.user_id,
      },
    );
    const declarantName = (
      await this.notifications.names([declaration.user_id])
    ).get(declaration.user_id);
    await this.notifications.notify({
      userIds: await this.notifications.adminsOf(cycle.tontine_id),
      type: NotificationType.DECLARATION_DISPUTED,
      tontineId: cycle.tontine_id,
      title: `Versement contesté · ${cycle.tontine.name}`,
      body: `Le bénéficiaire dit ne pas avoir reçu le versement de ${declarantName} : ${reason}`,
      data: { cycle_id: cycle.id, declaration_id: id },
    });
    await this.notifyDeclarant(
      declaration,
      cycle,
      NotificationType.DECLARATION_DISPUTED,
      `Versement contesté · ${cycle.tontine.name}`,
      `Le bénéficiaire dit ne pas avoir reçu votre versement : ${reason}. L'administrateur va trancher.`,
    );
    return this.view(await this.findDeclaration(id));
  }

  // ------------------------------------------------------------------
  // Fin de tour
  // ------------------------------------------------------------------

  /** Le bénéficiaire confirme avoir reçu toute la cagnotte. */
  async confirmReceipt(cycleId: string, userId: string) {
    const { cycle, memberships } = await this.loadCycle(cycleId, userId);
    this.assertOpen(cycle);
    if (cycle.beneficiary_id !== userId) {
      throw new ForbiddenException(
        'Seul le bénéficiaire du tour confirme la réception',
      );
    }
    const board = await this.summarize(cycle, memberships);
    if (board.summary.validated < board.summary.expected) {
      throw new BadRequestException(
        `Tous les versements ne sont pas encore validés (${board.summary.validated}/${board.summary.expected})`,
      );
    }
    const result = await this.cycles.update(
      { id: cycle.id, receipt_confirmed_at: IsNull() },
      { receipt_confirmed_at: new Date() },
    );
    if (!result.affected) {
      throw new ConflictException('La réception a déjà été confirmée');
    }
    await this.activity.record(
      cycle.tontine_id,
      userId,
      ActivityType.RECEIPT_CONFIRMED,
      { cycle_id: cycle.id, pot: board.pot, currency: board.currency },
    );
    await this.notifications.notify({
      userIds: await this.notifications.adminsOf(cycle.tontine_id),
      type: NotificationType.RECEIPT_CONFIRMED,
      tontineId: cycle.tontine_id,
      title: `Réception confirmée · ${cycle.tontine.name}`,
      body: `${cycle.beneficiary?.full_name ?? 'Le bénéficiaire'} a confirmé avoir reçu ${money(board.pot, board.currency)}. Vous pouvez clôturer le tour.`,
      data: { cycle_id: cycle.id },
    });
    return this.board(cycleId, userId);
  }

  /** L'administrateur clôt le tour ; le tour suivant est créé. */
  async close(cycleId: string, userId: string) {
    const { cycle, membership } = await this.loadCycle(cycleId, userId);
    if (membership.role !== MembershipRole.ADMIN) {
      throw new ForbiddenException("Seul l'administrateur clôt un tour");
    }
    this.assertOpen(cycle);
    if (!cycle.receipt_confirmed_at) {
      throw new BadRequestException(
        'Le bénéficiaire doit d’abord confirmer la réception',
      );
    }
    const result = await this.cycles.update(
      { id: cycle.id, closed_at: IsNull(), status: In(OPEN_CYCLE_STATUSES) },
      { closed_at: new Date(), closed_by: userId, status: CycleStatus.PAID },
    );
    if (!result.affected) {
      throw new ConflictException('Ce tour est déjà clôturé');
    }
    await this.activity.record(
      cycle.tontine_id,
      userId,
      ActivityType.CYCLE_CLOSED,
      { cycle_id: cycle.id, beneficiary_id: cycle.beneficiary_id },
    );

    const next = await this.cyclesService.advanceCycle(cycle.tontine_id);
    if (next) {
      await this.cyclesService.announceCycle(cycle.tontine, next);
    } else {
      await this.activity.record(
        cycle.tontine_id,
        userId,
        ActivityType.TONTINE_COMPLETED,
      );
      await this.notifications.notify({
        userIds: await this.notifications.membersOf(cycle.tontine_id),
        type: NotificationType.TONTINE_COMPLETED,
        tontineId: cycle.tontine_id,
        title: `${cycle.tontine.name} est terminée`,
        body: 'Chaque membre a reçu son tour. L’historique reste consultable dans l’app.',
      });
    }
    return {
      closed_cycle_id: cycle.id,
      next_cycle: next
        ? {
            id: next.id,
            beneficiary_id: next.beneficiary_id,
            due_at: next.due_at,
          }
        : null,
      tontine_completed: !next,
    };
  }

  // ------------------------------------------------------------------
  // Lecture
  // ------------------------------------------------------------------

  /** Tableau du tour : qui doit verser, qui a déclaré, qui valide, que reste-t-il. */
  async board(cycleId: string, userId: string) {
    const { cycle, membership, memberships } = await this.loadCycle(
      cycleId,
      userId,
    );
    const isAdmin = membership.role === MembershipRole.ADMIN;
    const isBeneficiary = cycle.beneficiary_id === userId;
    const summary = await this.summarize(cycle, memberships);
    const open = OPEN_CYCLE_STATUSES.includes(cycle.status) && !cycle.closed_at;

    return {
      cycle: {
        id: cycle.id,
        number: await this.cycleNumber(cycle),
        total: memberships.length,
        status: cycle.status,
        start_date: cycle.start_date,
        end_date: cycle.end_date,
        due_at: cycle.due_at,
        grace_until: cycle.grace_until,
        receipt_confirmed_at: cycle.receipt_confirmed_at,
        closed_at: cycle.closed_at,
        beneficiary: {
          id: cycle.beneficiary_id,
          full_name: cycle.beneficiary?.full_name ?? null,
        },
      },
      tontine: {
        id: cycle.tontine_id,
        name: cycle.tontine.name,
        timezone: cycle.tontine.timezone,
      },
      currency: summary.currency,
      contribution: summary.contribution,
      pot: summary.pot,
      contributors: summary.contributors,
      summary: summary.summary,
      me: {
        is_admin: isAdmin,
        is_beneficiary: isBeneficiary,
        can_declare:
          open &&
          !isBeneficiary &&
          !summary.contributors.find(
            (c) =>
              c.user_id === userId &&
              c.declaration &&
              c.declaration.status !== DeclarationStatus.REFUSED,
          ),
        can_confirm_receipt:
          open &&
          isBeneficiary &&
          !cycle.receipt_confirmed_at &&
          summary.summary.validated === summary.summary.expected,
        can_close: open && isAdmin && !!cycle.receipt_confirmed_at,
      },
    };
  }

  /** Déclarations qui attendent une décision de l'utilisateur. */
  async toReview(userId: string) {
    const rows = await this.declarations
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.cycle', 'c')
      .innerJoinAndSelect('d.tontine', 't')
      .innerJoinAndSelect('d.user', 'u')
      .innerJoin(
        Membership,
        'dm',
        'dm.tontine_id = d.tontine_id AND dm.user_id = d.user_id',
      )
      .innerJoin(
        Membership,
        'me',
        'me.tontine_id = d.tontine_id AND me.user_id = :userId',
        { userId },
      )
      .where('d.user_id <> :userId', { userId })
      .andWhere('c.status IN (:...open)', { open: OPEN_CYCLE_STATUSES })
      .andWhere(
        `(
          (d.status = :declared AND (
            (dm.role = :admin AND c.beneficiary_id = :userId)
            OR (dm.role <> :admin AND me.role = :admin)
          ))
          OR (d.status = :disputed AND me.role = :admin)
        )`,
        {
          declared: DeclarationStatus.DECLARED,
          disputed: DeclarationStatus.DISPUTED,
          admin: MembershipRole.ADMIN,
        },
      )
      .orderBy('d.created_at', 'ASC')
      .getMany();

    const proofCounts = await this.proofsService.countByDeclaration(
      rows.map((d) => d.id),
    );
    return rows.map((d) => ({
      ...this.view(d),
      proof_count: proofCounts.get(d.id) ?? 0,
      member: { id: d.user.id, full_name: d.user.full_name },
      tontine: { id: d.tontine.id, name: d.tontine.name },
      cycle: { id: d.cycle.id, beneficiary_id: d.cycle.beneficiary_id },
    }));
  }

  /** Historique des déclarations de l'utilisateur. */
  async mine(
    userId: string,
    options: { page?: number; limit?: number; year?: number } = {},
  ) {
    const page = options.page && options.page > 0 ? options.page : 1;
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
    const qb = this.declarations
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.tontine', 't')
      .where('d.user_id = :userId', { userId });
    if (options.year) {
      qb.andWhere('EXTRACT(YEAR FROM d.paid_on) = :year', {
        year: options.year,
      });
    }
    const [rows, total] = await qb
      .orderBy('d.paid_on', 'DESC')
      .addOrderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      data: rows.map((d) => ({
        ...this.view(d),
        tontine: { id: d.tontine.id, name: d.tontine.name },
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async findOne(id: string, userId: string) {
    const declaration = await this.findDeclaration(id);
    await this.assertMember(declaration.tontine_id, userId);
    return this.view(declaration);
  }

  // ------------------------------------------------------------------
  // Fil d'échanges
  // ------------------------------------------------------------------

  async listComments(id: string, userId: string) {
    const declaration = await this.findDeclaration(id);
    await this.assertMember(declaration.tontine_id, userId);
    const rows = await this.comments.find({
      where: { declaration_id: id },
      relations: ['author'],
      order: { created_at: 'ASC' },
      take: 200,
    });
    return rows.map((c) => ({
      id: c.id,
      body: c.body,
      created_at: c.created_at,
      author: { id: c.author.id, full_name: c.author.full_name },
    }));
  }

  /** Écrivent dans le fil : l'auteur, l'administrateur et le bénéficiaire du tour. */
  async addComment(id: string, userId: string, body: string) {
    const declaration = await this.findDeclaration(id);
    const membership = await this.assertMember(declaration.tontine_id, userId);
    const cycle = await this.cycles.findOneByOrFail({
      id: declaration.cycle_id,
    });
    const allowed =
      declaration.user_id === userId ||
      membership.role === MembershipRole.ADMIN ||
      cycle.beneficiary_id === userId;
    if (!allowed) {
      throw new ForbiddenException(
        "Seuls l'auteur, l'administrateur et le bénéficiaire échangent sur cette déclaration",
      );
    }
    const comment = await this.comments.save(
      this.comments.create({ declaration_id: id, author_id: userId, body }),
    );
    const participants = [
      declaration.user_id,
      cycle.beneficiary_id,
      ...(await this.notifications.adminsOf(declaration.tontine_id)),
    ].filter((p) => p !== userId);
    const author = (await this.notifications.names([userId])).get(userId);
    await this.notifications.notify({
      userIds: participants,
      type: NotificationType.NEW_COMMENT,
      tontineId: declaration.tontine_id,
      title: `Message de ${author}`,
      body: body.length > 140 ? `${body.slice(0, 137)}…` : body,
      data: { cycle_id: declaration.cycle_id, declaration_id: id },
    });
    return {
      id: comment.id,
      body: comment.body,
      created_at: comment.created_at,
    };
  }

  // ------------------------------------------------------------------
  // Notifications
  // ------------------------------------------------------------------

  /** Prévient qui doit trancher : l'admin, ou le bénéficiaire si l'admin a versé. */
  private async notifyValidators(
    declaration: Declaration,
    cycle: Cycle,
    title: string,
    body: string,
  ) {
    const admins = await this.notifications.adminsOf(cycle.tontine_id);
    const recipients = admins.includes(declaration.user_id)
      ? [cycle.beneficiary_id]
      : admins;
    await this.notifications.notify({
      userIds: recipients,
      type: NotificationType.DECLARATION_TO_REVIEW,
      tontineId: cycle.tontine_id,
      title,
      body,
      data: { cycle_id: cycle.id, declaration_id: declaration.id },
    });
  }

  private notifyDeclarant(
    declaration: Declaration,
    cycle: Cycle,
    type: NotificationType,
    title: string,
    body: string,
  ) {
    return this.notifications.notify({
      userIds: [declaration.user_id],
      type,
      tontineId: cycle.tontine_id,
      title,
      body,
      data: { cycle_id: cycle.id, declaration_id: declaration.id },
    });
  }

  /** Tous les versements validés : le bénéficiaire peut confirmer la réception. */
  private async notifyIfComplete(cycle: Cycle) {
    const memberships = await this.memberships.find({
      where: { tontine_id: cycle.tontine_id },
    });
    const { summary, pot, currency } = await this.summarize(cycle, memberships);
    if (summary.expected === 0 || summary.validated < summary.expected) return;
    await this.notifications.notify({
      userIds: [cycle.beneficiary_id],
      type: NotificationType.ALL_VALIDATED,
      tontineId: cycle.tontine_id,
      title: `Tous les versements sont validés · ${cycle.tontine.name}`,
      body: `Vérifiez que vous avez bien reçu ${money(pot, currency)}, puis confirmez la réception dans l'app.`,
      data: { cycle_id: cycle.id },
      dedupeKey: `all-validated:${cycle.id}`,
    });
  }

  // ------------------------------------------------------------------
  // Règles internes
  // ------------------------------------------------------------------

  private async summarize(cycle: Cycle, memberships: Membership[]) {
    const all = await this.declarations.find({
      where: { cycle_id: cycle.id },
      order: { created_at: 'DESC' },
    });
    const proofCounts = await this.proofsService.countByDeclaration(
      all.map((d) => d.id),
    );
    const reliability = await this.reliability.forUsers(
      memberships.map((m) => m.user_id),
    );
    const contributors = memberships
      .filter((m) => m.user_id !== cycle.beneficiary_id)
      .map((m) => {
        const own = all.filter((d) => d.user_id === m.user_id);
        // La déclaration en cours, sinon le dernier refus (pour en voir le motif).
        const current =
          own.find((d) => d.status !== DeclarationStatus.REFUSED) ?? own[0];
        const validator: Validator =
          m.role === MembershipRole.ADMIN ? 'BENEFICIARY' : 'ADMIN';
        return {
          user_id: m.user_id,
          full_name: m.user?.full_name ?? null,
          role: m.role,
          validator,
          reliability: reliability.get(m.user_id),
          declaration: current
            ? {
                ...this.view(current),
                proof_count: proofCounts.get(current.id) ?? 0,
              }
            : null,
        };
      });

    const count = (status: DeclarationStatus) =>
      contributors.filter((c) => c.declaration?.status === status).length;
    const expected = contributors.length;
    const potMinor = cycle.tontine.contribution_minor * expected;

    return {
      currency: cycle.tontine.currency,
      contribution: fromMinor(cycle.tontine.contribution_minor),
      pot: fromMinor(potMinor),
      contributors,
      summary: {
        expected,
        validated: count(DeclarationStatus.VALIDATED),
        declared: count(DeclarationStatus.DECLARED),
        needs_info: count(DeclarationStatus.NEEDS_INFO),
        disputed: count(DeclarationStatus.DISPUTED),
        missing: contributors.filter(
          (c) =>
            !c.declaration ||
            c.declaration.status === DeclarationStatus.REFUSED,
        ).length,
      },
    };
  }

  /** Statuts depuis lesquels le valideur peut trancher. */
  private reviewableStatuses(declaration: Declaration): DeclarationStatus[] {
    return declaration.status === DeclarationStatus.DISPUTED
      ? [DeclarationStatus.DISPUTED]
      : [DeclarationStatus.DECLARED, DeclarationStatus.NEEDS_INFO];
  }

  /**
   * Charge une déclaration à examiner et vérifie que l'utilisateur en est le
   * valideur : l'administrateur, ou le bénéficiaire du tour quand c'est
   * l'administrateur qui a versé. Personne ne valide son propre versement ;
   * une contestation est toujours tranchée par l'administrateur.
   */
  private async loadForReview(id: string, userId: string) {
    const declaration = await this.findDeclaration(id);
    const cycle = await this.cycleWithTontine(declaration.cycle_id);
    this.assertOpen(cycle);
    if (declaration.user_id === userId) {
      throw new ForbiddenException(
        'Vous ne pouvez pas examiner votre propre versement',
      );
    }
    const [reviewer, declarant] = await Promise.all([
      this.assertMember(cycle.tontine_id, userId),
      this.memberships.findOne({
        where: { tontine_id: cycle.tontine_id, user_id: declaration.user_id },
      }),
    ]);
    const reviewerIsAdmin = reviewer.role === MembershipRole.ADMIN;
    const allowed =
      declaration.status === DeclarationStatus.DISPUTED
        ? reviewerIsAdmin
        : declarant?.role === MembershipRole.ADMIN
          ? cycle.beneficiary_id === userId
          : reviewerIsAdmin;
    if (!allowed) {
      throw new ForbiddenException(
        declarant?.role === MembershipRole.ADMIN
          ? "Les versements de l'administrateur sont validés par le bénéficiaire du tour"
          : "Seul l'administrateur valide les versements",
      );
    }
    return { declaration, cycle };
  }

  /**
   * Change l'état d'une déclaration seulement si elle est encore dans l'un des
   * états attendus : deux décisions simultanées ne peuvent pas s'écraser.
   */
  private async transition(
    declaration: Declaration,
    from: DeclarationStatus[],
    changes: Partial<Declaration>,
    message: string,
  ) {
    if (!from.includes(declaration.status)) {
      throw new BadRequestException(message);
    }
    const result = await this.declarations.update(
      { id: declaration.id, status: In(from) },
      changes,
    );
    if (!result.affected) {
      throw new ConflictException(
        'La déclaration a changé entre-temps ; rechargez la page',
      );
    }
  }

  private assertOpen(cycle: Cycle) {
    if (!OPEN_CYCLE_STATUSES.includes(cycle.status) || cycle.closed_at) {
      throw new BadRequestException('Ce tour est clôturé');
    }
  }

  /** La date de paiement n'est pas dans le futur, ni trop ancienne. */
  private assertPaidOn(paidOn: string, cycle: Cycle) {
    const zone = cycle.tontine.timezone;
    const date = DateTime.fromISO(paidOn, { zone });
    if (!date.isValid) {
      throw new BadRequestException('Date de paiement invalide');
    }
    const today = DateTime.now().setZone(zone).toISODate() as string;
    if (paidOn > today) {
      throw new BadRequestException(
        'La date de paiement ne peut pas être dans le futur',
      );
    }
    const earliest = DateTime.fromISO(cycle.start_date, { zone })
      .minus({ days: MAX_DAYS_BEFORE_START })
      .toISODate() as string;
    if (paidOn < earliest) {
      throw new BadRequestException('La date de paiement est trop ancienne');
    }
  }

  private async loadCycle(
    cycleId: string,
    userId: string,
  ): Promise<CycleContext> {
    const cycle = await this.cycles.findOne({
      where: { id: cycleId },
      relations: ['tontine', 'beneficiary'],
    });
    if (!cycle) throw new NotFoundException('Tour introuvable');
    const memberships = await this.memberships.find({
      where: { tontine_id: cycle.tontine_id },
      relations: ['user'],
      order: { position: 'ASC' },
    });
    const membership = memberships.find((m) => m.user_id === userId);
    if (!membership) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
    return { cycle, membership, memberships };
  }

  private async cycleWithTontine(cycleId: string): Promise<Cycle> {
    const cycle = await this.cycles.findOne({
      where: { id: cycleId },
      relations: ['tontine'],
    });
    if (!cycle) throw new NotFoundException('Tour introuvable');
    return cycle;
  }

  private async cycleNumber(cycle: Cycle): Promise<number> {
    return this.cycles
      .createQueryBuilder('c')
      .where('c.tontine_id = :id', { id: cycle.tontine_id })
      .andWhere('c.created_at <= :at', { at: cycle.created_at })
      .getCount();
  }

  private async findDeclaration(id: string): Promise<Declaration> {
    const declaration = await this.declarations.findOne({ where: { id } });
    if (!declaration) throw new NotFoundException('Déclaration introuvable');
    return declaration;
  }

  private async assertMember(
    tontineId: string,
    userId: string,
  ): Promise<Membership> {
    const membership = await this.memberships.findOne({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (!membership) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
    return membership;
  }

  /** Forme publique d'une déclaration : jamais de donnée de contact. */
  private view(d: Declaration) {
    return {
      id: d.id,
      cycle_id: d.cycle_id,
      tontine_id: d.tontine_id,
      user_id: d.user_id,
      amount: d.amount ?? fromMinor(d.amount_minor),
      currency: d.currency,
      method: d.method,
      reference: d.reference,
      paid_on: d.paid_on,
      note: d.note,
      status: d.status,
      reviewed_by: d.reviewed_by,
      reviewed_at: d.reviewed_at,
      review_reason: d.review_reason,
      on_time: d.on_time,
      created_at: d.created_at,
      updated_at: d.updated_at,
    };
  }
}
