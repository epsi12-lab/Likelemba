import { Frequency, SelectionMethod } from '../../../common/entities/tontine.entity';
export declare class CreateTontineDto {
    name: string;
    description?: string;
    amount_per_member: number;
    frequency: Frequency;
    selection_method: SelectionMethod;
}
