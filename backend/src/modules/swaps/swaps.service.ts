import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ActivityType } from '../../common/entities/activity-event.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import {
  SelectionMethod,
  Tontine,
  TontineStatus,
} from '../../common/entities/tontine.entity';
import { SwapStatus, TurnSwap } from '../../common/entities/turn-swap.entity';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../../common/entities/notification.entity';

const OPEN = [SwapStatus.PENDING_TARGET, SwapStatus.PENDING_ADMIN];

/**
 * Échange de tours entre deux membres. Règles (décisions de l'étape 3) :
 * - ordre fixe seulement (en tirage au sort, l'ordre à venir n'existe pas) ;
 * - les deux membres sont d'accord, puis l'administrateur approuve ;
 * - seulement des tours pas encore commencés : aucun des deux n'a reçu ni
 *   ne reçoit le tour en cours ;
 * - l'administrateur, toujours servi en dernier, n'échange pas son tour ;
 * - une seule demande ouverte à la fois par membre dans une tontine.
 */
@Injectable()
export class SwapsService {
  constructor(
    @InjectRepository(TurnSwap)
    private readonly swaps: Repository<TurnSwap>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(Cycle)
    private readonly cycles: Repository<Cycle>,
    @InjectRepository(Tontine)
    private readonly tontines: Repository<Tontine>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Message aux personnes concernées par une demande d'échange. */
  private async tell(
    swap: TurnSwap,
    userIds: string[],
    type: NotificationType,
    title: (tontine: string) => string,
    body: (names: { requester: string; target: string }) => string,
  ) {
    const [tontine, names] = await Promise.all([
      this.tontines.findOneBy({ id: swap.tontine_id }),
      this.notifications.names([swap.requester_id, swap.target_id]),
    ]);
    await this.notifications.notify({
      userIds,
      type,
      tontineId: swap.tontine_id,
      title: title(tontine?.name ?? 'Tontine'),
      body: body({
        requester: names.get(swap.requester_id) ?? 'Un membre',
        target: names.get(swap.target_id) ?? 'un membre',
      }),
      data: { swap_id: swap.id },
    });
  }

  async request(
    tontineId: string,
    requesterId: string,
    targetId: string,
    message?: string,
  ) {
    if (requesterId === targetId) {
      throw new BadRequestException('Choisissez un autre membre');
    }
    await this.assertEligible(tontineId, requesterId, targetId);

    const busy = await this.swaps.exists({
      where: [
        {
          tontine_id: tontineId,
          requester_id: In([requesterId, targetId]),
          status: In(OPEN),
        },
        {
          tontine_id: tontineId,
          target_id: In([requesterId, targetId]),
          status: In(OPEN),
        },
      ],
    });
    if (busy) {
      throw new ConflictException(
        'Une demande d’échange est déjà en cours pour l’un de vous deux',
      );
    }

    const swap = await this.swaps.save(
      this.swaps.create({
        tontine_id: tontineId,
        requester_id: requesterId,
        target_id: targetId,
        message: message || null,
      }),
    );
    await this.activity.record(
      tontineId,
      requesterId,
      ActivityType.SWAP_REQUESTED,
      {
        swap_id: swap.id,
        member_id: targetId,
      },
    );
    await this.tell(
      swap,
      [targetId],
      NotificationType.SWAP_REQUESTED,
      (t) => `Échange de tours proposé · ${t}`,
      (n) =>
        `${n.requester} vous propose d'échanger vos tours${message ? ` : « ${message} »` : '.'}`,
    );
    return this.view(swap.id);
  }

  /** Le membre sollicité accepte : la demande passe à l'administrateur. */
  async accept(id: string, userId: string) {
    const swap = await this.find(id);
    if (swap.target_id !== userId) {
      throw new ForbiddenException('Seul le membre sollicité peut accepter');
    }
    await this.assertEligible(
      swap.tontine_id,
      swap.requester_id,
      swap.target_id,
    );
    await this.transition(swap, [SwapStatus.PENDING_TARGET], {
      status: SwapStatus.PENDING_ADMIN,
    });
    await this.activity.record(
      swap.tontine_id,
      userId,
      ActivityType.SWAP_ACCEPTED,
      {
        swap_id: id,
        member_id: swap.requester_id,
      },
    );
    await this.tell(
      swap,
      await this.notifications.adminsOf(swap.tontine_id),
      NotificationType.SWAP_TO_APPROVE,
      (t) => `Échange de tours à approuver · ${t}`,
      (n) =>
        `${n.requester} et ${n.target} sont d'accord pour échanger leurs tours.`,
    );
    await this.tell(
      swap,
      [swap.requester_id],
      NotificationType.SWAP_DECIDED,
      (t) => `Échange accepté · ${t}`,
      (n) =>
        `${n.target} a accepté. L'administrateur doit maintenant approuver.`,
    );
    return this.view(id);
  }

  async decline(id: string, userId: string, reason?: string) {
    const swap = await this.find(id);
    if (swap.target_id !== userId) {
      throw new ForbiddenException('Seul le membre sollicité peut refuser');
    }
    await this.transition(swap, [SwapStatus.PENDING_TARGET], {
      status: SwapStatus.DECLINED,
      decided_by: userId,
      decision_reason: reason || null,
    });
    await this.activity.record(
      swap.tontine_id,
      userId,
      ActivityType.SWAP_DECLINED,
      {
        swap_id: id,
        member_id: swap.requester_id,
      },
    );
    await this.tell(
      swap,
      [swap.requester_id],
      NotificationType.SWAP_DECIDED,
      (t) => `Échange refusé · ${t}`,
      (n) =>
        `${n.target} préfère garder son tour${reason ? ` : « ${reason} »` : '.'}`,
    );
    return this.view(id);
  }

  async cancel(id: string, userId: string) {
    const swap = await this.find(id);
    if (swap.requester_id !== userId) {
      throw new ForbiddenException('Seul l’auteur peut annuler sa demande');
    }
    await this.transition(swap, OPEN, { status: SwapStatus.CANCELLED });
    await this.activity.record(
      swap.tontine_id,
      userId,
      ActivityType.SWAP_CANCELLED,
      {
        swap_id: id,
        member_id: swap.target_id,
      },
    );
    return this.view(id);
  }

  /**
   * L'administrateur approuve : les positions des deux membres sont échangées,
   * dans la même transaction que le changement de statut.
   */
  async approve(id: string, adminId: string) {
    const swap = await this.find(id);
    await this.assertAdmin(swap.tontine_id, adminId);
    if (swap.status !== SwapStatus.PENDING_ADMIN) {
      throw new BadRequestException(
        'Cette demande n’attend pas votre approbation',
      );
    }
    // Les règles sont revérifiées : un tour a pu commencer depuis la demande.
    await this.assertEligible(
      swap.tontine_id,
      swap.requester_id,
      swap.target_id,
    );

    await this.db.transaction(async (tx) => {
      const result = await tx.update(
        TurnSwap,
        { id, status: SwapStatus.PENDING_ADMIN },
        { status: SwapStatus.APPROVED, decided_by: adminId },
      );
      if (!result.affected) {
        throw new ConflictException('La demande a changé entre-temps');
      }
      const [a, b] = await Promise.all([
        tx.findOneByOrFail(Membership, {
          tontine_id: swap.tontine_id,
          user_id: swap.requester_id,
        }),
        tx.findOneByOrFail(Membership, {
          tontine_id: swap.tontine_id,
          user_id: swap.target_id,
        }),
      ]);
      await tx.update(Membership, { id: a.id }, { position: b.position });
      await tx.update(Membership, { id: b.id }, { position: a.position });
    });

    await this.activity.record(
      swap.tontine_id,
      adminId,
      ActivityType.SWAP_APPROVED,
      {
        swap_id: id,
        member_id: swap.requester_id,
        other_member_id: swap.target_id,
      },
    );
    await this.tell(
      swap,
      [swap.requester_id, swap.target_id],
      NotificationType.SWAP_DECIDED,
      (t) => `Échange approuvé · ${t}`,
      (n) => `Les tours de ${n.requester} et ${n.target} sont inversés.`,
    );
    return this.view(id);
  }

  async reject(id: string, adminId: string, reason: string) {
    const swap = await this.find(id);
    await this.assertAdmin(swap.tontine_id, adminId);
    await this.transition(swap, [SwapStatus.PENDING_ADMIN], {
      status: SwapStatus.REJECTED,
      decided_by: adminId,
      decision_reason: reason,
    });
    await this.activity.record(
      swap.tontine_id,
      adminId,
      ActivityType.SWAP_REJECTED,
      {
        swap_id: id,
        member_id: swap.requester_id,
        other_member_id: swap.target_id,
      },
    );
    await this.tell(
      swap,
      [swap.requester_id, swap.target_id],
      NotificationType.SWAP_DECIDED,
      (t) => `Échange refusé par l'administrateur · ${t}`,
      () => `Motif : ${reason}`,
    );
    return this.view(id);
  }

  /** Demandes d'une tontine (les plus récentes d'abord), visibles par les membres. */
  async list(tontineId: string, userId: string) {
    const member = await this.memberships.exists({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (!member) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
    const rows = await this.swaps.find({
      where: { tontine_id: tontineId },
      relations: ['requester', 'target'],
      order: { created_at: 'DESC' },
      take: 50,
    });
    return rows.map((s) => this.toView(s));
  }

  // ------------------------------------------------------------------

  private async assertEligible(
    tontineId: string,
    requesterId: string,
    targetId: string,
  ) {
    const tontine = await this.tontines.findOneBy({ id: tontineId });
    if (!tontine) throw new NotFoundException('Tontine introuvable');
    if (tontine.selection_method !== SelectionMethod.FIXED) {
      throw new BadRequestException(
        'Les échanges de tours ne concernent que les tontines en ordre fixe',
      );
    }
    if (
      ![TontineStatus.PENDING, TontineStatus.ACTIVE].includes(tontine.status)
    ) {
      throw new BadRequestException('Cette tontine est terminée');
    }
    const members = await this.memberships.find({
      where: { tontine_id: tontineId, user_id: In([requesterId, targetId]) },
    });
    const requester = members.find((m) => m.user_id === requesterId);
    const target = members.find((m) => m.user_id === targetId);
    if (!requester) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
    if (!target)
      throw new BadRequestException('Ce membre n’est pas dans la tontine');
    if ([requester, target].some((m) => m.role === MembershipRole.ADMIN)) {
      throw new BadRequestException(
        "L'administrateur passe toujours en dernier : son tour ne s'échange pas",
      );
    }
    const started = await this.cycles.exists({
      where: {
        tontine_id: tontineId,
        beneficiary_id: In([requesterId, targetId]),
      },
    });
    if (started) {
      throw new BadRequestException(
        'Seuls des tours pas encore commencés peuvent être échangés',
      );
    }
  }

  private async assertAdmin(tontineId: string, userId: string) {
    const admin = await this.memberships.exists({
      where: {
        tontine_id: tontineId,
        user_id: userId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!admin) {
      throw new ForbiddenException("Seul l'administrateur décide des échanges");
    }
  }

  private async transition(
    swap: TurnSwap,
    from: SwapStatus[],
    changes: Partial<TurnSwap>,
  ) {
    if (!from.includes(swap.status)) {
      throw new BadRequestException('Cette demande est déjà traitée');
    }
    const result = await this.swaps.update(
      { id: swap.id, status: In(from) },
      changes,
    );
    if (!result.affected) {
      throw new ConflictException('La demande a changé entre-temps');
    }
  }

  private async find(id: string) {
    const swap = await this.swaps.findOneBy({ id });
    if (!swap) throw new NotFoundException('Demande introuvable');
    return swap;
  }

  private async view(id: string) {
    const swap = await this.swaps.findOneOrFail({
      where: { id },
      relations: ['requester', 'target'],
    });
    return this.toView(swap);
  }

  private toView(s: TurnSwap) {
    return {
      id: s.id,
      tontine_id: s.tontine_id,
      status: s.status,
      message: s.message,
      decision_reason: s.decision_reason,
      requester: { id: s.requester.id, full_name: s.requester.full_name },
      target: { id: s.target.id, full_name: s.target.full_name },
      created_at: s.created_at,
      updated_at: s.updated_at,
    };
  }
}
