import { IsString, Matches } from 'class-validator';

export class DeleteAccountDto {
  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'PIN invalide' })
  pin: string;
}
