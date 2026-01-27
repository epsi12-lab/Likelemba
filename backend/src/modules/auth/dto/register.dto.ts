import { IsString, IsPhoneNumber, Length } from 'class-validator';

export class RegisterDto {
  @IsPhoneNumber('CD')
  phone_number: string;

  @IsString()
  full_name: string;

  @IsString()
  @Length(4, 6)
  pin: string;
}
