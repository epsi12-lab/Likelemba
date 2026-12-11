import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ValidateBy, ValidationOptions } from 'class-validator';
import {
  type CountryCode,
  parsePhoneNumberFromString,
} from 'libphonenumber-js';

/**
 * Pays dont les numéros sont acceptés, configurable par
 * SUPPORTED_PHONE_COUNTRIES (codes ISO séparés par des virgules).
 */
export function supportedPhoneCountries(): CountryCode[] {
  return (process.env.SUPPORTED_PHONE_COUNTRIES ?? 'CD,FR,BE')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean) as CountryCode[];
}

/**
 * Renvoie le numéro au format international E.164 (+243812345678), ou null
 * s'il est invalide ou d'un pays non pris en charge. Accepte les espaces,
 * tirets et l'oubli du « + » initial (243812345678).
 */
export function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let raw = value.replace(/[\s.\-()]/g, '');
  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;
  if (!raw.startsWith('+')) raw = `+${raw}`;
  const parsed = parsePhoneNumberFromString(raw);
  if (!parsed || !parsed.isValid() || !parsed.country) return null;
  if (!supportedPhoneCountries().includes(parsed.country)) return null;
  return parsed.number;
}

/**
 * Champ « numéro de téléphone » d'un DTO : normalise en E.164 puis refuse
 * tout numéro invalide ou d'un pays non pris en charge.
 */
export function PhoneField(options?: ValidationOptions) {
  return applyDecorators(
    Transform(
      ({ value }: { value: unknown }) => normalizePhone(value) ?? value,
    ),
    ValidateBy(
      {
        name: 'isSupportedPhone',
        validator: {
          validate: (value: unknown) =>
            typeof value === 'string' && normalizePhone(value) === value,
          defaultMessage: () =>
            `Numéro de téléphone invalide ou pays non pris en charge (${supportedPhoneCountries().join(', ')})`,
        },
      },
      options,
    ),
  );
}
