import { User } from './user.entity';
import { Cycle } from './cycle.entity';
import { Currency } from './tontine.entity';
export declare enum TransactionType {
    CONTRIBUTION = "CONTRIBUTION",
    PAYOUT = "PAYOUT",
    FEE = "FEE"
}
export declare enum TransactionStatus {
    PENDING = "PENDING",
    SUCCESS = "SUCCESS",
    FAILED = "FAILED"
}
export declare class Transaction {
    id: string;
    cycle_id: string;
    cycle: Cycle;
    user_id: string;
    user: User;
    type: TransactionType;
    amount: number;
    fee_amount: number;
    aggregator_fee: number;
    currency: Currency;
    provider_ref: string;
    status: TransactionStatus;
    created_at: Date;
    updated_at: Date;
}
