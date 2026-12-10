import { PartialType } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { CreateTontineDto } from './create-tontine.dto';

export class JoinTontineDto {
  @IsString()
  @Length(4, 36)
  inviteCode: string;
}

/** Tous les champs de création, facultatifs ; le service décide lesquels sont modifiables. */
export class UpdateTontineDto extends PartialType(CreateTontineDto) {}
