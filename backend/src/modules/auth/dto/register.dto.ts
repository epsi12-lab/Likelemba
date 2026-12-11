import { IsString, Length, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { NEW_PIN_MESSAGE, NEW_PIN_REGEX } from '../pin-policy';
import { PhoneField } from '../../../common/phone';

export class RegisterDto {
  @PhoneField()
  phone_number: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  full_name: string;

  @Matches(NEW_PIN_REGEX, { message: NEW_PIN_MESSAGE })
  @MaxLength(6)
  pin: string;
}
