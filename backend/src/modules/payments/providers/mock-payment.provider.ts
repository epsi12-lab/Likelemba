import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentProvider,
  PaymentInitResult,
  WebhookResult,
} from '../../../common/interfaces/payment-provider.interface';

/**
 * MockPaymentProvider - Fournisseur de paiement simulé pour les tests.
 * Simule le comportement d'un agrégateur Mobile Money sans frais réels.
 */
@Injectable()
export class MockPaymentProvider implements IPaymentProvider {
  private readonly logger = new Logger(MockPaymentProvider.name);

  // Taux de succès simulé (100% pour les tests E2E par défaut)
  private readonly successRate = 1.0;

  // Frais simulés de l'agrégateur (2$ fixe pour simplifier les tests e2e, sinon % par défaut)
  private readonly fixedFee = 2.0;
  private readonly collectFeeRate = 0.02;
  private readonly payoutFeeRate = 0.025;

  /**
   * Simule l'initiation d'une cotisation (paiement entrant)
   */
  async initiateContribution(params: {
    amount: number;
    phoneNumber: string;
    reference: string;
    cycleId: string;
    userId: string;
  }): Promise<PaymentInitResult> {
    this.logger.log(
      `[MOCK] Initiation cotisation: ${params.amount}$ de ${params.phoneNumber}`,
    );

    // Pas de délai pendant les tests E2E pour éviter les timeouts
    if (process.env.NODE_ENV !== 'test') {
      await this.simulateNetworkDelay();
    }

    // Génère une référence de transaction simulée
    const mockRef = this.generateMockReference('CONTRIB');

    // Simule un succès ou échec basé sur le taux de succès
    const isSuccess = Math.random() < this.successRate;

    const result: PaymentInitResult = {
      success: isSuccess,
      provider_ref: mockRef,
      message: isSuccess
        ? `[MOCK] Cotisation de ${params.amount}$ initiée avec succès`
        : `[MOCK] Échec simulé de la cotisation`,
      estimated_fee: this.estimateFee(params.amount, 'CONTRIBUTION'),
    };

    this.logger.log(
      `[MOCK] Résultat cotisation: ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - Ref: ${mockRef}`,
    );

    return result;
  }

  /**
   * Simule l'initiation d'un versement du pot (paiement sortant)
   */
  async initiatePayout(params: {
    amount: number;
    phoneNumber: string;
    reference: string;
    cycleId: string;
    beneficiaryId: string;
    likelembaFee: number;
    aggregatorFee: number;
  }): Promise<PaymentInitResult> {
    const netAmount = params.amount - params.likelembaFee - params.aggregatorFee;

    this.logger.log(
      `[MOCK] Initiation payout: ${netAmount}$ (brut: ${params.amount}$) vers ${params.phoneNumber}`,
    );
    this.logger.log(
      `[MOCK] Détail: Frais Likelemba: ${params.likelembaFee}$, Frais agrégateur: ${params.aggregatorFee}$`,
    );

    // Pas de délai pendant les tests E2E
    if (process.env.NODE_ENV !== 'test') {
      await this.simulateNetworkDelay();
    }

    // Génère une référence de transaction simulée
    const mockRef = this.generateMockReference('PAYOUT');

    // Simule un succès ou échec
    const isSuccess = Math.random() < this.successRate;

    const result: PaymentInitResult = {
      success: isSuccess,
      provider_ref: mockRef,
      message: isSuccess
        ? `[MOCK] Versement de ${netAmount}$ initié avec succès vers ${params.phoneNumber}`
        : `[MOCK] Échec simulé du versement`,
      estimated_fee: params.aggregatorFee,
    };

    this.logger.log(
      `[MOCK] Résultat payout: ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - Ref: ${mockRef}`,
    );

    return result;
  }

  /**
   * Simule le traitement d'un webhook de confirmation
   */
  async handleWebhook(payload: any): Promise<WebhookResult> {
    this.logger.log(`[MOCK] Webhook reçu: ${JSON.stringify(payload)}`);

    // Extrait les informations du payload simulé
    const transactionId = payload.transaction_id || payload.transactionId;
    const providerRef = payload.provider_ref || payload.reference;
    const status = payload.status || 'SUCCESS';
    const amount = payload.amount || 0;

    const result: WebhookResult = {
      transactionId,
      status: status as 'SUCCESS' | 'FAILED' | 'PENDING',
      provider_ref: providerRef,
      amount,
      fee: payload.fee || 0,
    };

    this.logger.log(
      `[MOCK] Webhook traité: Transaction ${transactionId} - Status: ${status}`,
    );

    return result;
  }

  /**
   * Estime les frais de l'agrégateur pour un montant donné
   */
  estimateFee(amount: number, type: 'CONTRIBUTION' | 'PAYOUT'): number {
    // Pendant les tests E2E, on utilise un frais fixe pour la prévisibilité
    if (process.env.NODE_ENV === 'test') {
      return this.fixedFee;
    }
    const rate = type === 'CONTRIBUTION' ? this.collectFeeRate : this.payoutFeeRate;
    const fee = Math.round(amount * rate * 100) / 100; // Arrondi à 2 décimales
    return fee;
  }

  /**
   * Génère une référence de transaction simulée
   */
  private generateMockReference(prefix: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9).toUpperCase();
    return `MOCK-${prefix}-${timestamp}-${random}`;
  }

  /**
   * Simule un délai réseau (entre 500ms et 2000ms)
   */
  private async simulateNetworkDelay(): Promise<void> {
    const delay = Math.floor(Math.random() * 1500) + 500;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
