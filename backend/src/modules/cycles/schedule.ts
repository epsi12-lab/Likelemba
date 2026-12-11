import { DateTime } from 'luxon';
import { Frequency } from '../../common/entities/tontine.entity';

/** Heure locale de l'échéance de chaque tour. */
export const DUE_HOUR = 18;

export interface CycleSchedule {
  /** Date locale de début du tour (AAAA-MM-JJ). */
  start_date: string;
  /** Date locale de l'échéance (AAAA-MM-JJ). */
  end_date: string;
  /** Échéance : 18 h heure locale, en instant absolu. */
  due_at: Date;
  /** Fin du délai de grâce : due_at + grace_days jours, à 18 h locale. */
  grace_until: Date;
}

const PERIOD: Record<
  Frequency,
  { days?: number; weeks?: number; months?: number }
> = {
  [Frequency.DAILY]: { days: 1 },
  [Frequency.WEEKLY]: { weeks: 1 },
  [Frequency.MONTHLY]: { months: 1 },
};

/**
 * Calcule l'échéance d'un tour dans le fuseau de la tontine, pour que
 * « 18 h » signifie 18 h à Kinshasa pour une tontine de Kinshasa et 18 h à
 * Paris pour une tontine de Paris, quel que soit le fuseau du serveur, et
 * en suivant les changements d'heure.
 */
export function computeSchedule(
  start: Date,
  frequency: Frequency,
  timezone: string,
  graceDays: number,
): CycleSchedule {
  const localStart = DateTime.fromJSDate(start, { zone: timezone });
  if (!localStart.isValid) {
    throw new RangeError(`Fuseau horaire invalide : ${timezone}`);
  }
  const due = localStart
    .plus(PERIOD[frequency])
    .set({ hour: DUE_HOUR, minute: 0, second: 0, millisecond: 0 });
  const graceEnd = due.plus({ days: graceDays });
  return {
    start_date: localStart.toISODate(),
    end_date: due.toISODate(),
    due_at: due.toJSDate(),
    grace_until: graceEnd.toJSDate(),
  };
}

/** Date locale (AAAA-MM-JJ) d'un instant dans un fuseau donné. */
export function localDate(instant: Date, timezone: string): string {
  return DateTime.fromJSDate(instant, { zone: timezone }).toISODate()!;
}
