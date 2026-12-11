import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsTimeZone,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  Frequency,
  SelectionMethod,
  Currency,
  MAX_GRACE_DAYS,
} from '../../../common/entities/tontine.entity';
import { MAX_CONTRIBUTION } from '../../../common/money';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTontineDto {
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name: string;

  @Transform(trim)
  @IsString()
  @Length(0, 500)
  @IsOptional()
  description?: string;

  /** En unités majeures, 2 décimales au plus (50 ou 50.25). */
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(MAX_CONTRIBUTION)
  amount_per_member: number;

  @IsEnum(Currency)
  currency: Currency;

  @IsEnum(Frequency)
  frequency: Frequency;

  @IsEnum(SelectionMethod)
  selection_method: SelectionMethod;

  /** Fuseau horaire IANA, par exemple Europe/Paris ou Africa/Kinshasa. */
  @IsTimeZone()
  timezone: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_GRACE_DAYS)
  grace_days?: number;
}
