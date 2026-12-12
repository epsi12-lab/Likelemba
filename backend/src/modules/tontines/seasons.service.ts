import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Tontine, TontineStatus } from '../../common/entities/tontine.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import {
  SeasonInvitation,
  SeasonInvitationStatus,
} from '../../common/entities/season-invitation.entity';
import { User } from '../../common/entities/user.entity';
import { ActivityService } from '../activity/activity.service';
import { ActivityType } from '../../common/entities/activity-event.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../../common/entities/notification.entity';
import { computeRotation } from '../cycles/rotation';
import { TontinesService } from './tontines.service';

/**
 * Saisons : relancer une tontine terminée avec les mêmes personnes, sans
 * nouvelle adhésion. La saison suivante est une nouvelle tontine reliée à la
 * précédente ; l'historique de chaque saison reste intact.
 */
@Injectable()
export class SeasonsService {
  constructor(
    @InjectRepository(Tontine)
    private readonly tontines: Repository<Tontine>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(Cycle)
    private readonly cycles: Repository<Cycle>,
    @InjectRepository(SeasonInvitation)
    private readonly invitations: Repository<SeasonInvitation>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly tontinesService: TontinesService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * L'administrateur d'une tontine terminée lance la saison suivante : mêmes
   * réglages (modifiables tant qu'elle n'a pas démarré), nouveau code, et une
   * invitation pour chaque membre resté jusqu'au bout, dans l'ordre où il a
   * reçu. Une saison ne se relance qu'une fois.
   */
  async relaunch(tontineId: string, adminId: string) {
    const previous = await this.tontines.findOne({ where: { id: tontineId } });
    if (!previous) throw new NotFoundException('Tontine introuvable');
    const members = await this.memberships.find({
      where: { tontine_id: tontineId },
    });
    const admin = members.find((m) => m.user_id === adminId);
    if (!admin || admin.role !== MembershipRole.ADMIN) {
      throw new ForbiddenException(
        "Seul l'administrateur peut relancer la tontine.",
      );
    }
    if (previous.status !== TontineStatus.COMPLETED) {
      throw new BadRequestException(
        'Une tontine se relance une fois tous ses tours terminés.',
      );
    }
    if (await this.tontines.exists({ where: { previous_id: tontineId } })) {
      throw new BadRequestException(
        'La saison suivante de cette tontine existe déjà.',
      );
    }

    // Ordre de la saison précédente : celui dans lequel chacun a reçu.
    const cycles = await this.cycles.find({ where: { tontine_id: tontineId } });
    const rank = new Map(
      computeRotation(members, cycles, previous.selection_method).map(
        (t, i) => [t.user_id, i + 1],
      ),
    );
    const active = await this.users.find({
      where: {
        id: In(members.map((m) => m.user_id)),
        deleted_at: IsNull(),
      },
      select: ['id'],
    });
    const stillHere = new Set(active.map((u) => u.id));
    const invitees = members
      .filter((m) => m.role !== MembershipRole.ADMIN)
      .filter((m) => stillHere.has(m.user_id))
      .sort((a, b) => (rank.get(a.user_id) ?? 0) - (rank.get(b.user_id) ?? 0));

    const season = await this.tontines.manager.transaction(async (tx) => {
      const created = await tx.save(
        tx.create(Tontine, {
          name: previous.name,
          description: previous.description,
          contribution_minor: previous.contribution_minor,
          currency: previous.currency,
          frequency: previous.frequency,
          selection_method: previous.selection_method,
          timezone: previous.timezone,
          grace_days: previous.grace_days,
          creator_id: adminId,
          season: previous.season + 1,
          series_id: previous.series_id ?? previous.id,
          previous_id: previous.id,
          invite_code: await this.tontinesService.generateUniqueInviteCode(),
          invite_code_expires_at: this.tontinesService.computeInviteExpiry(),
        }),
      );
      // L'administrateur garde le dernier tour ; sa position reste après les
      // rangs des invités pour qu'un nouveau venu se place à la suite.
      await tx.save(
        tx.create(Membership, {
          tontine_id: created.id,
          user_id: adminId,
          role: MembershipRole.ADMIN,
          position: invitees.length + 1,
        }),
      );
      if (invitees.length) {
        await tx.save(
          invitees.map((m, i) =>
            tx.create(SeasonInvitation, {
              tontine_id: created.id,
              user_id: m.user_id,
              position: i + 1,
            }),
          ),
        );
      }
      return created;
    });

    await this.activity.record(
      season.id,
      adminId,
      ActivityType.SEASON_CREATED,
      {
        season: season.season,
      },
    );
    await this.notifications.notify({
      userIds: invitees.map((m) => m.user_id),
      type: NotificationType.SEASON_INVITED,
      title: `Saison ${season.season} · ${season.name}`,
      body: 'La tontine repart pour une nouvelle saison. Dites dans l’app si vous participez.',
    });
    return { id: season.id, season: season.season, invited: invitees.length };
  }

  /** Mes invitations en attente, pour l'accueil. */
  async mine(userId: string) {
    const rows = await this.invitations.find({
      where: { user_id: userId, status: SeasonInvitationStatus.PENDING },
      relations: ['tontine', 'tontine.creator'],
      order: { created_at: 'DESC' },
    });
    return rows
      .filter((r) => r.tontine?.status === TontineStatus.PENDING)
      .map((r) => ({
        id: r.id,
        created_at: r.created_at,
        tontine: {
          id: r.tontine_id,
          name: r.tontine.name,
          season: r.tontine.season,
          amount_per_member: r.tontine.amount_per_member,
          currency: r.tontine.currency,
          frequency: r.tontine.frequency,
          admin: r.tontine.creator?.full_name ?? null,
        },
      }));
  }

  /** Invitations d'une saison, pour son administrateur. */
  async list(tontineId: string, adminId: string) {
    await this.assertAdmin(tontineId, adminId);
    const rows = await this.invitations.find({
      where: { tontine_id: tontineId },
      relations: ['user'],
      order: { position: 'ASC' },
    });
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      decided_at: r.decided_at,
      user: { id: r.user_id, full_name: r.user?.full_name ?? null },
    }));
  }

  /** Le membre invité répond ; accepter le fait entrer dans la saison. */
  async answer(invitationId: string, userId: string, accept: boolean) {
    const invitation = await this.invitations.findOne({
      where: { id: invitationId },
      relations: ['tontine', 'user'],
    });
    if (!invitation || invitation.user_id !== userId) {
      throw new NotFoundException('Invitation introuvable');
    }
    if (invitation.status !== SeasonInvitationStatus.PENDING) {
      throw new BadRequestException(
        'Vous avez déjà répondu à cette invitation.',
      );
    }
    const season = invitation.tontine;
    if (season.status !== TontineStatus.PENDING) {
      throw new BadRequestException(
        'Cette saison a déjà démarré : il n’est plus possible d’y entrer.',
      );
    }

    // Réponse atomique : deux touchers simultanés ne comptent qu'une fois.
    const result = await this.invitations.update(
      { id: invitationId, status: SeasonInvitationStatus.PENDING },
      {
        status: accept
          ? SeasonInvitationStatus.ACCEPTED
          : SeasonInvitationStatus.DECLINED,
        decided_at: new Date(),
      },
    );
    if (!result.affected) {
      throw new BadRequestException(
        'Vous avez déjà répondu à cette invitation.',
      );
    }

    if (accept) {
      const already = await this.memberships.exists({
        where: { tontine_id: season.id, user_id: userId },
      });
      if (!already) {
        // Reprend son rang de la saison précédente, sauf s'il est déjà pris
        // (ordre réorganisé, nouveau venu) : il passe alors à la suite.
        const taken = await this.memberships.exists({
          where: { tontine_id: season.id, position: invitation.position },
        });
        let position = invitation.position;
        if (taken) {
          const max = await this.memberships
            .createQueryBuilder('m')
            .select('MAX(m.position)', 'max')
            .where('m.tontine_id = :id', { id: season.id })
            .getRawOne<{ max: number | null }>();
          position = (Number(max?.max) || 0) + 1;
        }
        await this.memberships.save(
          this.memberships.create({
            tontine_id: season.id,
            user_id: userId,
            role: MembershipRole.MEMBER,
            position,
          }),
        );
      }
      await this.activity.record(season.id, userId, ActivityType.MEMBER_JOINED);
    } else {
      await this.activity.record(
        season.id,
        userId,
        ActivityType.SEASON_DECLINED,
      );
    }

    const name = invitation.user?.full_name ?? 'Un membre';
    await this.notifications.notify({
      userIds: [season.creator_id],
      type: NotificationType.SEASON_ANSWERED,
      tontineId: season.id,
      title: `Saison ${season.season} · ${season.name}`,
      body: accept
        ? `${name} participe à la nouvelle saison.`
        : `${name} ne participe pas à la nouvelle saison.`,
    });
    return {
      id: invitationId,
      status: accept ? 'ACCEPTED' : 'DECLINED',
      tontine_id: season.id,
    };
  }

  /** Au démarrage, les invitations sans réponse expirent. */
  async expire(tontineId: string) {
    await this.invitations.update(
      { tontine_id: tontineId, status: SeasonInvitationStatus.PENDING },
      { status: SeasonInvitationStatus.EXPIRED, decided_at: new Date() },
    );
  }

  /**
   * Saisons voisines visibles par l'utilisateur (celles dont il est membre),
   * et possibilité de relancer pour l'administrateur.
   */
  async neighbours(tontine: Tontine, userId: string, isAdmin: boolean) {
    const [previous, next] = await Promise.all([
      tontine.previous_id
        ? this.tontines.findOne({ where: { id: tontine.previous_id } })
        : null,
      this.tontines.findOne({ where: { previous_id: tontine.id } }),
    ]);
    const visible = async (t: Tontine | null) =>
      t &&
      (await this.memberships.exists({
        where: { tontine_id: t.id, user_id: userId },
      }))
        ? { id: t.id, season: t.season, status: t.status }
        : null;
    return {
      previous: await visible(previous),
      next: await visible(next),
      can_relaunch:
        isAdmin && tontine.status === TontineStatus.COMPLETED && !next,
    };
  }

  private async assertAdmin(tontineId: string, userId: string) {
    const isAdmin = await this.memberships.exists({
      where: {
        tontine_id: tontineId,
        user_id: userId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!isAdmin) {
      throw new ForbiddenException(
        "Seul l'administrateur voit les réponses des membres.",
      );
    }
  }
}
