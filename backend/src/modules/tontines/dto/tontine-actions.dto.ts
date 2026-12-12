import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { CreateTontineDto } from './create-tontine.dto';

export class JoinTontineDto {
  @IsString()
  @Length(4, 36)
  inviteCode: string;
}

/** Tous les champs de création, facultatifs ; le service décide lesquels sont modifiables. */
export class UpdateTontineDto extends PartialType(CreateTontineDto) {}

/** Transmission du rôle d'administrateur, confirmée par le PIN. */
export class TransferAdminDto {
  @IsUUID()
  user_id: string;

  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'PIN invalide' })
  pin: string;
}

/**
 * Ordre de passage choisi par l'administrateur (ordre fixe, avant le
 * démarrage) : tous les membres sauf lui, du premier au dernier tour.
 */
export class SetOrderDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  user_ids: string[];
}
