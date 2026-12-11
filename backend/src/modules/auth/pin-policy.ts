/**
 * Règles d'un nouveau PIN (constat C4 de l'audit) : 6 chiffres, ni répétition
 * d'un même chiffre, ni suite croissante ou décroissante. Les PIN à 4
 * chiffres créés avant cette règle restent acceptés à la connexion, mais
 * l'app demande de les changer.
 */
export const NEW_PIN_REGEX = /^\d{6}$/;
export const NEW_PIN_MESSAGE = 'Le PIN doit contenir exactement 6 chiffres';
export const LEGACY_PIN_REGEX = /^\d{4,6}$/;

export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((d, i) => d - digits[i]);
  return steps.every((s) => s === 1) || steps.every((s) => s === -1);
}

export const WEAK_PIN_MESSAGE =
  'Ce PIN est trop facile à deviner (chiffres identiques ou qui se suivent). Choisissez-en un autre.';
