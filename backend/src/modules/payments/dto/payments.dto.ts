import {
  IsNumber,
  IsPositive,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { PinDto } from '../../auth/dto/auth.dto';

export class PayoutDto extends PinDto {
  @IsUUID()
  cycleId: string;
}

export class ContributeDto extends PayoutDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  /** Numéro Mobile Money débité (peut différer du numéro du compte). */
  @IsString()
  @Length(8, 20)
  phoneNumber: string;
}
