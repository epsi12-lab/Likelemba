import { User } from './user.entity';
import { Tontine } from './tontine.entity';
export declare enum CycleStatus {
    ACTIVE = "ACTIVE",
    OPEN = "OPEN",
    COLLECTING = "COLLECTING",
    PAID = "PAID",
    DELAYED = "DELAYED"
}
export declare class Cycle {
    id: string;
    tontine_id: string;
    tontine: Tontine;
    beneficiary_id: string;
    beneficiary: User;
    start_date: Date;
    end_date: Date;
    status: CycleStatus;
    created_at: Date;
    updated_at: Date;
}
