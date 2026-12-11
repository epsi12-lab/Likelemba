/** Retire les espaces autour d'une chaîne reçue (à utiliser avec @Transform). */
export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
