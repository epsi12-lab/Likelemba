import { IsString, IsNumber, IsEnum, IsOptional, Min } from 'class-validator';
import { Frequency, SelectionMethod } from '../../../common/entities/tontine.entity';

export class CreateTontineDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(1)
  amount_per_member: number;

  @IsEnum(Frequency)
  frequency: Frequency;

  @IsEnum(SelectionMethod)
  selection_method: SelectionMethod;
}
