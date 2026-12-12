import {
  Equals,
  IsBoolean,
  IsEmail,
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class StaffLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(1, 200)
  password: string;

  @Matches(/^\d{6}$/, { message: 'Code à 6 chiffres attendu' })
  code: string;
}

/** Toute action du back-office porte un motif, consigné au journal. */
export class ReasonDto {
  @IsString()
  @Length(5, 500, { message: 'Motif obligatoire (5 caractères au moins)' })
  reason: string;
}

/**
 * Réinitialisation du PIN : la demande doit venir du numéro du compte
 * (message WhatsApp ou SMS reçu de ce numéro), règle validée le 12/12/2026.
 */
export class ResetCodeDto extends ReasonDto {
  @IsBoolean()
  @Equals(true, {
    message: 'Confirmez que la demande a été reçue depuis le numéro du compte.',
  })
  verified_from_account_number: boolean;
}
