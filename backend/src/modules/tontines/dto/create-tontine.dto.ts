import { IsString, IsNumber, IsEnum, IsOptional, Min } from 'class-validator';
import {
  Frequency,
  SelectionMethod,
  Currency,
} from '../../../common/entities/tontine.entity';

export class CreateTontineDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(1)
  amount_per_member: number;

  @IsEnum(Currency)
  currency: Currency;

  @IsEnum(Frequency)
  frequency: Frequency;

  @IsEnum(SelectionMethod)
  selection_method: SelectionMethod;
}
