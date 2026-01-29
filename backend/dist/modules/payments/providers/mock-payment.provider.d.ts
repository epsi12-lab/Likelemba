import { IPaymentProvider, PaymentInitResult, WebhookResult } from '../../../common/interfaces/payment-provider.interface';
import { Currency } from '../../../common/entities/tontine.entity';
export declare class MockPaymentProvider implements IPaymentProvider {
    private readonly logger;
    private readonly successRate;
    private readonly fixedFee;
    private readonly fixedFeeCDF;
    private readonly collectFeeRate;
    private readonly payoutFeeRate;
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
    private generateMockReference;
    private simulateNetworkDelay;
}
