import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DateTime } from 'luxon';
import { In, IsNull, Repository } from 'typeorm';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import {
  Declaration,
  DeclarationStatus,
} from '../../common/entities/declaration.entity';
import { Membership } from '../../common/entities/membership.entity';
import { NotificationType } from '../../common/entities/notification.entity';
import { fromMinor } from '../../common/money';
import { NotificationsService } from './notifications.service';
import { localDateTime, money, nameOf } from './texts';

/** Heure locale à partir de laquelle les rappels du jour partent. */
export const REMINDER_HOUR = 9;

type ReminderKind = 'J-3' | 'J-1' | 'J' | 'LATE';

/** Rappel à envoyer aujourd'hui pour ce tour, d'après les dates locales. */
export function reminderKind(
  now: DateTime,
  dueDay: string,
  graceEndDay: string,
): ReminderKind | null {
  if (now.hour < REMINDER_HOUR) return null;
  const today = now.toISODate() as string;
  if (today > graceEndDay) return 'LATE';
  const days = DateTime.fromISO(dueDay, { zone: now.zone }).diff(
    DateTime.fromISO(today, { zone: now.zone }),
    'days',
  ).days;
  if (days === 3) return 'J-3';
  if (days === 1) return 'J-1';
  if (days === 0) return 'J';
  return null;
}

/**
 * Rappels de versement, à l'heure locale de chaque tontine, envoyés seulement
 * aux membres qui n'ont pas encore déclaré (ou dont la déclaration a été
 * refusée ou attend une précision). Le traitement tourne toutes les heures ;
 * la clé anti-doublon garantit un seul envoi par rappel, même après une panne.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @InjectRepository(Cycle) private readonly cycles: Repository<Cycle>,
    @InjectRepository(Declaration)
    private readonly declarations: Repository<Declaration>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async run(now: Date = new Date()): Promise<number> {
    const open = await this.cycles.find({
      where: {
        status: In([CycleStatus.ACTIVE, CycleStatus.DELAYED]),
        closed_at: IsNull(),
      },
      relations: ['tontine', 'beneficiary'],
    });
    let sent = 0;
    for (const cycle of open) {
      try {
        sent += await this.remind(cycle, now);
      } catch (error) {
        this.logger.error(
          `Rappels du tour ${cycle.id} : ${(error as Error).message}`,
        );
      }
    }
    return sent;
  }

  private async remind(cycle: Cycle, now: Date): Promise<number> {
    const tz = cycle.tontine.timezone;
    const due = cycle.due_at ?? new Date(cycle.end_date);
    const graceEnd = cycle.grace_until ?? due;
    const local = DateTime.fromJSDate(now).setZone(tz);
    const kind = reminderKind(
      local,
      DateTime.fromJSDate(due).setZone(tz).toISODate() as string,
      DateTime.fromJSDate(graceEnd).setZone(tz).toISODate() as string,
    );
    if (!kind) return 0;

    const [members, declarations] = await Promise.all([
      this.memberships.find({ where: { tontine_id: cycle.tontine_id } }),
      this.declarations.find({ where: { cycle_id: cycle.id } }),
    ]);
    const settled = new Set(
      declarations
        .filter((d) =>
          [
            DeclarationStatus.DECLARED,
            DeclarationStatus.VALIDATED,
            DeclarationStatus.DISPUTED,
          ].includes(d.status),
        )
        .map((d) => d.user_id),
    );
    const pending = members
      .map((m) => m.user_id)
      .filter((id) => id !== cycle.beneficiary_id && !settled.has(id));
    if (pending.length === 0) return 0;

    const tontine = cycle.tontine;
    const amount = money(
      fromMinor(tontine.contribution_minor),
      tontine.currency,
    );
    const beneficiary = nameOf(cycle.beneficiary);
    const deadline = localDateTime(due, tz);
    const when = { 'J-3': 'dans 3 jours', 'J-1': 'demain', J: "aujourd'hui" };

    await this.notifications.notify({
      userIds: pending,
      type: kind === 'LATE' ? NotificationType.LATE : NotificationType.REMINDER,
      tontineId: tontine.id,
      title:
        kind === 'LATE'
          ? `Versement en retard · ${tontine.name}`
          : `Versement ${when[kind]} · ${tontine.name}`,
      body:
        kind === 'LATE'
          ? `Le délai de grâce est passé. Versez ${amount} à ${beneficiary} et déclarez-le dès que possible.`
          : `Versez ${amount} à ${beneficiary} avant le ${deadline}, puis déclarez-le dans l'app.`,
      data: { cycle_id: cycle.id },
      dedupeKey: `reminder:${cycle.id}:${kind}`,
    });

    if (kind === 'LATE') {
      await this.notifications.notify({
        userIds: await this.notifications.adminsOf(tontine.id),
        type: NotificationType.LATE,
        tontineId: tontine.id,
        title: `Versements en retard · ${tontine.name}`,
        body: `${pending.length} membre(s) n'ont pas encore déclaré leur versement pour le tour de ${beneficiary}.`,
        data: { cycle_id: cycle.id },
        dedupeKey: `late-admin:${cycle.id}`,
      });
    }
    return pending.length;
  }
}
