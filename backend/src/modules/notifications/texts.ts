import { DateTime } from 'luxon';

const SYMBOL: Record<string, string> = { EUR: '€', USD: '$', CDF: 'FC' };

/** Même présentation que l'app : « 1 250,50 € », « 25 000 FC ». */
export function money(amount: string | number, currency: string): string {
  const digits = currency === 'CDF' ? 0 : 2;
  const value = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(amount));
  return `${value} ${SYMBOL[currency] ?? currency}`;
}

/** « 28 décembre à 18h00 », dans le fuseau de la tontine. */
export function localDateTime(date: Date, timezone: string): string {
  return DateTime.fromJSDate(date)
    .setZone(timezone)
    .setLocale('fr')
    .toFormat("d LLLL 'à' HH'h'mm");
}

/** « Bruno », ou « Un membre » si le nom manque. */
export function nameOf(user?: { full_name?: string | null } | null): string {
  return user?.full_name?.trim() || 'Un membre';
}
