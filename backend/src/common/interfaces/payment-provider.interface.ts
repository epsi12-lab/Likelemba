import { Currency } from '../entities/tontine.entity';

/**
 * Interface abstraite pour les fournisseurs de paiement Mobile Money.
 * Permet de changer d'agrégateur sans modifier le code métier.
 */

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
  /**
   * Initier un paiement entrant (cotisation d'un membre)
   */
  initiateContribution(params: {
    amount: number;
    currency: Currency;
    phoneNumber: string;
    reference: string;
    cycleId: string;
    userId: string;
  }): Promise<PaymentInitResult>;

  /**
   * Initier un paiement sortant (versement du pot au bénéficiaire)
   */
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

  /**
   * Traiter le webhook de confirmation de l'agrégateur
   */
  handleWebhook(payload: any): Promise<WebhookResult>;

  /**
   * Estimer les frais de l'agrégateur pour un montant donné
   */
  estimateFee(
    amount: number,
    type: 'CONTRIBUTION' | 'PAYOUT',
    currency?: Currency,
  ): number;
}
