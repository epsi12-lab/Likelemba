import { IsString, Length, Matches } from 'class-validator';
import { PhoneField } from '../../../common/phone';
import {
  LEGACY_PIN_REGEX,
  NEW_PIN_MESSAGE,
  NEW_PIN_REGEX,
} from '../pin-policy';

const OTP_REGEX = /^\d{6}$/;
const OTP_MESSAGE = 'Le code de vérification contient 6 chiffres';

export class PhoneNumberDto {
  @PhoneField()
  phone_number: string;
}

export class VerifyOtpDto extends PhoneNumberDto {
  @Matches(OTP_REGEX, { message: OTP_MESSAGE })
  otp: string;
}

export class ResetPinDto extends VerifyOtpDto {
  @Matches(NEW_PIN_REGEX, { message: NEW_PIN_MESSAGE })
  new_pin: string;
}

export class ChangePinDto {
  @IsString()
  @Matches(LEGACY_PIN_REGEX, { message: 'PIN actuel invalide' })
  current_pin: string;

  @Matches(NEW_PIN_REGEX, { message: NEW_PIN_MESSAGE })
  new_pin: string;
}

export class PinDto {
  @IsString()
  @Length(4, 6)
  @Matches(LEGACY_PIN_REGEX, { message: 'PIN invalide' })
  pin: string;
}
