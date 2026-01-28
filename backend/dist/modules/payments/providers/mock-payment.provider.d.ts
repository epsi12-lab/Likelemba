import { IPaymentProvider, PaymentInitResult, WebhookResult } from '../../../common/interfaces/payment-provider.interface';
export declare class MockPaymentProvider implements IPaymentProvider {
    private readonly logger;
    private readonly successRate;
    private readonly fixedFee;
    private readonly collectFeeRate;
    private readonly payoutFeeRate;
    initiateContribution(params: {
        amount: number;
        phoneNumber: string;
        reference: string;
        cycleId: string;
        userId: string;
    }): Promise<PaymentInitResult>;
    initiatePayout(params: {
        amount: number;
        phoneNumber: string;
        reference: string;
        cycleId: string;
        beneficiaryId: string;
        likelembaFee: number;
        aggregatorFee: number;
    }): Promise<PaymentInitResult>;
    handleWebhook(payload: any): Promise<WebhookResult>;
    estimateFee(amount: number, type: 'CONTRIBUTION' | 'PAYOUT'): number;
    private generateMockReference;
    private simulateNetworkDelay;
}
