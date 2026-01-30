import { PaymentsService } from './payments.service';
import { AuthService } from '../auth/auth.service';
export declare class PaymentsController {
    private readonly paymentsService;
    private readonly authService;
    constructor(paymentsService: PaymentsService, authService: AuthService);
    initiateContribution(req: any, body: {
        cycleId: string;
        userId: string;
        amount: number;
        phoneNumber: string;
        pin: string;
    }): Promise<{
        success: boolean;
        message: string;
        transaction: {
            id: string;
            amount: number;
            status: import("../../common/entities/transaction.entity").TransactionStatus;
            provider_ref: string;
            aggregator_fee: number;
        };
    }>;
    initiatePayout(req: any, body: {
        cycleId: string;
        beneficiaryId: string;
        totalAmount: number;
        phoneNumber: string;
        memberCount: number;
        pin: string;
    }): Promise<{
        success: boolean;
        message: string;
        transaction: {
            id: string;
            amount: number;
            fee_amount: number;
            aggregator_fee: number;
            status: import("../../common/entities/transaction.entity").TransactionStatus;
            provider_ref: string;
        };
    }>;
    handleWebhook(payload: any): Promise<{
        success: boolean;
        message: string;
    }>;
    estimateFees(amount: string, type: 'CONTRIBUTION' | 'PAYOUT', memberCount: string): {
        amount: number;
        type: "CONTRIBUTION" | "PAYOUT";
        memberCount: number;
        fees: {
            aggregator: number;
            likelemba: number;
            total: number;
        };
        netAmount: number;
    };
    getMyTransactions(req: any): Promise<import("../../common/entities/transaction.entity").Transaction[]>;
}
