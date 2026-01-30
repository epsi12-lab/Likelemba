import { User } from './user.entity';
export declare enum TontineStatus {
    PENDING = "PENDING",
    ACTIVE = "ACTIVE",
    COMPLETED = "COMPLETED"
}
export declare enum SelectionMethod {
    FIXED = "FIXED",
    RANDOM = "RANDOM"
}
export declare enum Frequency {
    DAILY = "DAILY",
    WEEKLY = "WEEKLY",
    MONTHLY = "MONTHLY"
}
export declare enum Currency {
    USD = "USD",
    CDF = "CDF"
}
export declare class Tontine {
    id: string;
    name: string;
    description: string;
    amount_per_member: number;
    currency: Currency;
    frequency: Frequency;
    status: TontineStatus;
    selection_method: SelectionMethod;
    creator_id: string;
    creator: User;
    invite_code: string;
    created_at: Date;
    updated_at: Date;
}
