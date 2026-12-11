/**
 * Montants : toujours stockés en base comme des entiers en unités mineures
 * (centimes), jamais en nombres à virgule flottante. La conversion se fait
 * une seule fois, à l'entrée et à la sortie de l'API.
 */

/** Décimales autorisées à la saisie, identiques pour EUR, USD et CDF (ISO 4217). */
export const MINOR_UNIT_DIGITS = 2;
const FACTOR = 10 ** MINOR_UNIT_DIGITS;

/** Montant maximal d'une cotisation, en unités majeures. */
export const MAX_CONTRIBUTION = 10_000_000;

/** 50.25 -> 5025. Le montant doit déjà être validé (2 décimales au plus). */
export function toMinor(amount: number): number {
  const minor = Math.round(amount * FACTOR);
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`Montant hors limites : ${amount}`);
  }
  return minor;
}

/** 5025 -> "50.25" (chaîne décimale, comme renvoyait l'ancienne colonne numeric). */
export function fromMinor(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const units = Math.floor(abs / FACTOR);
  const cents = String(abs % FACTOR).padStart(MINOR_UNIT_DIGITS, '0');
  return `${sign}${units}.${cents}`;
}
