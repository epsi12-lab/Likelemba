import { Currency } from '../entities/tontine.entity';
export interface PaymentInitResult {
    success: boolean;
    provider_ref: string;
    message: string;
    estimated_fee?: number;
}
export interface WebhookResult {
    transactionId: string;
    status: 'SUCCESS' | 'FAILED' | 'PENDING';
    provider_ref: string;
    amount: number;
    currency?: Currency;
    fee?: number;
}
export interface IPaymentProvider {
    initiateContribution(params: {
        amount: number;
        currency: Currency;
        phoneNumber: string;
        reference: string;
        cycleId: string;
        userId: string;
    }): Promise<PaymentInitResult>;
    initiatePayout(params: {
        amount: number;
        currency: Currency;
        phoneNumber: string;
        reference: string;
        cycleId: string;
        beneficiaryId: string;
        likelembaFee: number;
        aggregatorFee: number;
    }): Promise<PaymentInitResult>;
    handleWebhook(payload: any): Promise<WebhookResult>;
    estimateFee(amount: number, type: 'CONTRIBUTION' | 'PAYOUT', currency?: Currency): number;
}
