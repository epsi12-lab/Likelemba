/**
 * Masque un numéro de téléphone pour les journaux : garde l'indicatif et les
 * deux derniers chiffres (ex. +243******78).
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '(inconnu)';
  const digits = phone.replace(/\s/g, '');
  if (digits.length <= 6) return '***';
  return `${digits.slice(0, 4)}${'*'.repeat(digits.length - 6)}${digits.slice(-2)}`;
}
