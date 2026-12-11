import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { PaymentMethod } from '../../../common/entities/declaration.entity';
import { trim } from '../../../common/transforms';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDeclarationDto {
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  /** Référence de l'opération : numéro de transaction, libellé de virement… */
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  @IsOptional()
  reference?: string;

  /** Date du paiement (AAAA-MM-JJ), dans le fuseau de la tontine. */
  @Matches(ISO_DATE, { message: 'paid_on doit être une date AAAA-MM-JJ' })
  paid_on: string;

  @Transform(trim)
  @IsString()
  @Length(0, 500)
  @IsOptional()
  note?: string;
}

export class UpdateDeclarationDto {
  @IsEnum(PaymentMethod)
  @IsOptional()
  method?: PaymentMethod;

  @Transform(trim)
  @IsString()
  @Length(0, 100)
  @IsOptional()
  reference?: string;

  @Matches(ISO_DATE, { message: 'paid_on doit être une date AAAA-MM-JJ' })
  @IsOptional()
  paid_on?: string;

  @Transform(trim)
  @IsString()
  @Length(0, 500)
  @IsOptional()
  note?: string;
}

export class ReasonDto {
  @Transform(trim)
  @IsString()
  @Length(3, 500)
  reason: string;
}

export class CommentDto {
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  body: string;
}
