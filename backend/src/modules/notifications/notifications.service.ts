import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Repository } from 'typeorm';
import {
  DevicePlatform,
  DeviceToken,
} from '../../common/entities/device-token.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import {
  Notification,
  NotificationCategory,
  NotificationType,
} from '../../common/entities/notification.entity';
import { User } from '../../common/entities/user.entity';
import { PUSH_SENDER, type PushSender } from './push-sender';

/** Durée de conservation des notifications dans le centre. */
const RETENTION_DAYS = 90;
/** Un jeton non renouvelé depuis ce délai est considéré abandonné. */
const TOKEN_STALE_DAYS = 60;

export interface NotifyInput {
  userIds: string[];
  type: NotificationType;
  tontineId?: string | null;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Clé anti-doublon ; complétée par l'utilisateur côté base. */
  dedupeKey?: string;
}

const CATEGORY: Partial<Record<NotificationType, NotificationCategory>> = {
  [NotificationType.REMINDER]: NotificationCategory.REMINDER,
  [NotificationType.LATE]: NotificationCategory.REMINDER,
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
    @InjectRepository(DeviceToken)
    private readonly devices: Repository<DeviceToken>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
  ) {}

  // ------------------------------------------------------------------
  // Envoi
  // ------------------------------------------------------------------

  /**
   * Enregistre la notification dans le centre de chaque destinataire, puis
   * l'envoie en push selon ses préférences. Ne fait jamais échouer l'action
   * qui l'a déclenchée : une panne d'envoi est seulement journalisée.
   */
  async notify(input: NotifyInput): Promise<void> {
    const userIds = [...new Set(input.userIds)].filter(Boolean);
    if (userIds.length === 0) return;
    const category = CATEGORY[input.type] ?? NotificationCategory.ACTIVITY;
    const data = {
      type: input.type,
      ...(input.tontineId ? { tontine_id: input.tontineId } : {}),
      ...(input.data ?? {}),
    };
    try {
      const inserted = await this.notifications
        .createQueryBuilder()
        .insert()
        .values(
          userIds.map((user_id) => ({
            user_id,
            tontine_id: input.tontineId ?? null,
            type: input.type,
            category,
            title: input.title.slice(0, 120),
            body: input.body.slice(0, 500),
            data,
            dedupe_key: input.dedupeKey ?? null,
          })),
        )
        .orIgnore()
        .returning(['id', 'user_id'])
        .execute();
      const recipients = (
        inserted.raw as { id: string; user_id: string }[]
      ).map((r) => r.user_id);
      await this.pushTo(recipients, category, {
        title: input.title,
        body: input.body,
        data,
      });
    } catch (error) {
      this.logger.error(
        `Notification ${input.type} non envoyée : ${(error as Error).message}`,
      );
    }
  }

  /** Noms d'affichage, pour composer les messages. */
  async names(userIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(userIds)].filter(Boolean);
    if (ids.length === 0) return new Map();
    const rows = await this.users.find({
      where: { id: In(ids) },
      select: { id: true, full_name: true },
    });
    return new Map(rows.map((u) => [u.id, u.full_name?.trim() || 'Un membre']));
  }

  async adminsOf(tontineId: string): Promise<string[]> {
    const rows = await this.memberships.find({
      where: { tontine_id: tontineId, role: MembershipRole.ADMIN },
      select: { user_id: true },
    });
    return rows.map((r) => r.user_id);
  }

  async membersOf(tontineId: string): Promise<string[]> {
    const rows = await this.memberships.find({
      where: { tontine_id: tontineId },
      select: { user_id: true },
    });
    return rows.map((r) => r.user_id);
  }

  private async pushTo(
    userIds: string[],
    category: NotificationCategory,
    message: { title: string; body: string; data: Record<string, string> },
  ) {
    if (userIds.length === 0) return;
    const preference =
      category === NotificationCategory.REMINDER
        ? 'push_reminders'
        : 'push_activity';
    const allowed = await this.users.find({
      where: { id: In(userIds), [preference]: true },
      select: { id: true },
    });
    if (allowed.length === 0) return;
    const tokens = await this.devices.find({
      where: { user_id: In(allowed.map((u) => u.id)) },
      select: { token: true },
    });
    if (tokens.length === 0) return;
    const invalid = await this.push.send(
      tokens.map((t) => t.token),
      message,
    );
    if (invalid.length > 0) await this.devices.delete({ token: In(invalid) });
  }

  // ------------------------------------------------------------------
  // Centre de notifications
  // ------------------------------------------------------------------

  async list(userId: string, options: { limit?: number; before?: Date } = {}) {
    const limit = Math.min(Math.max(options.limit ?? 30, 1), 100);
    const [items, unread] = await Promise.all([
      this.notifications.find({
        where: {
          user_id: userId,
          ...(options.before ? { created_at: LessThan(options.before) } : {}),
        },
        order: { created_at: 'DESC' },
        take: limit,
      }),
      this.unreadCount(userId),
    ]);
    return { items: items.map((n) => this.view(n)), unread };
  }

  unreadCount(userId: string) {
    return this.notifications.count({
      where: { user_id: userId, read_at: IsNull() },
    });
  }

  async markRead(userId: string, id: string) {
    const result = await this.notifications.update(
      { id, user_id: userId },
      { read_at: () => 'COALESCE(read_at, now())' },
    );
    if (!result.affected)
      throw new NotFoundException('Notification introuvable');
    return { unread: await this.unreadCount(userId) };
  }

  async markAllRead(userId: string) {
    await this.notifications.update(
      { user_id: userId, read_at: IsNull() },
      { read_at: new Date() },
    );
    return { unread: 0 };
  }

  // ------------------------------------------------------------------
  // Appareils et préférences
  // ------------------------------------------------------------------

  /** Enregistre (ou rattache au compte connecté) le jeton push d'un appareil. */
  async registerDevice(
    userId: string,
    token: string,
    platform: DevicePlatform,
  ) {
    await this.devices.upsert(
      { user_id: userId, token, platform, last_seen_at: new Date() },
      { conflictPaths: ['token'] },
    );
  }

  /** À appeler à la déconnexion : l'appareil ne reçoit plus rien pour ce compte. */
  async unregisterDevice(userId: string, token: string) {
    await this.devices.delete({ user_id: userId, token });
  }

  async settings(userId: string) {
    const user = await this.users.findOneOrFail({
      where: { id: userId },
      select: { id: true, push_reminders: true, push_activity: true },
    });
    return {
      push_reminders: user.push_reminders,
      push_activity: user.push_activity,
    };
  }

  async updateSettings(
    userId: string,
    changes: { push_reminders?: boolean; push_activity?: boolean },
  ) {
    const update = Object.fromEntries(
      Object.entries(changes).filter(([, v]) => typeof v === 'boolean'),
    );
    if (Object.keys(update).length > 0) {
      await this.users.update({ id: userId }, update);
    }
    return this.settings(userId);
  }

  // ------------------------------------------------------------------
  // Hygiène
  // ------------------------------------------------------------------

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purge() {
    const day = 86_400_000;
    const { affected } = await this.notifications.delete({
      created_at: LessThan(new Date(Date.now() - RETENTION_DAYS * day)),
    });
    await this.devices.delete({
      last_seen_at: LessThan(new Date(Date.now() - TOKEN_STALE_DAYS * day)),
    });
    if (affected)
      this.logger.log(`${affected} notification(s) ancienne(s) supprimée(s)`);
  }

  private view(n: Notification) {
    return {
      id: n.id,
      type: n.type,
      category: n.category,
      tontine_id: n.tontine_id,
      title: n.title,
      body: n.body,
      data: n.data,
      read: n.read_at !== null,
      created_at: n.created_at,
    };
  }
}
