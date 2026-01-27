import { IsPhoneNumber, IsString, Length } from 'class-validator';

export class LoginDto {
  @IsPhoneNumber('CD')
  phone_number: string;

  @IsString()
  @Length(4, 6)
  pin: string;
}
