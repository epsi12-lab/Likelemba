import { Frequency, SelectionMethod, Currency } from '../../../common/entities/tontine.entity';
export declare class CreateTontineDto {
    name: string;
    description?: string;
    amount_per_member: number;
    currency: Currency;
    frequency: Frequency;
    selection_method: SelectionMethod;
}
