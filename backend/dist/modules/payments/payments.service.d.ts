import { Repository } from 'typeorm';
import { Transaction } from '../../common/entities/transaction.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import type { IPaymentProvider, PaymentInitResult } from '../../common/interfaces/payment-provider.interface';
export declare class PaymentsService {
    private readonly transactionRepository;
    private readonly cycleRepository;
    private readonly paymentProvider;
    private readonly logger;
    constructor(transactionRepository: Repository<Transaction>, cycleRepository: Repository<Cycle>, paymentProvider: IPaymentProvider);
    initiateContribution(cycleId: string, userId: string, amount: number, phoneNumber: string): Promise<{
        transaction: Transaction;
        paymentResult: PaymentInitResult;
    }>;
    initiatePayout(cycleId: string, beneficiaryId: string, totalAmount: number, phoneNumber: string, memberCount: number): Promise<{
        transaction: Transaction;
        paymentResult: PaymentInitResult;
    }>;
    handleWebhook(payload: any): Promise<{
        success: boolean;
        message: string;
    }>;
    getUserTransactions(userId: string): Promise<Transaction[]>;
    estimateTotalFees(amount: number, type: 'CONTRIBUTION' | 'PAYOUT', memberCount: number): {
        aggregatorFee: number;
        likelembaFee: number;
        totalFees: number;
        netAmount: number;
    };
}
