import { IsString, Matches } from 'class-validator';
import { PhoneField } from '../../../common/phone';
import { LEGACY_PIN_REGEX } from '../pin-policy';

export class LoginDto {
  @PhoneField()
  phone_number: string;

  // 4 à 6 chiffres : les comptes créés avant la règle des 6 chiffres doivent
  // pouvoir se connecter pour changer leur PIN.
  @IsString()
  @Matches(LEGACY_PIN_REGEX, { message: 'PIN invalide' })
  pin: string;
}
