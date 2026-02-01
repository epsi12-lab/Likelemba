import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus, TransactionType } from '../../common/entities/transaction.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Currency } from '../../common/entities/tontine.entity';
import type { IPaymentProvider, PaymentInitResult, WebhookResult } from '../../common/interfaces/payment-provider.interface';

// Constantes de monétisation
const LIKELEMBA_FEE_RATE = 0.02; // 2% de commission Likelemba
const FREE_MEMBER_THRESHOLD = 4; // Gratuit pour 4 membres ou moins

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    @InjectRepository(Cycle)
    private readonly cycleRepository: Repository<Cycle>,
    @Inject('PAYMENT_PROVIDER')
    private readonly paymentProvider: IPaymentProvider,
  ) {}

  /**
   * Initie une cotisation pour un membre
   */
  async initiateContribution(
    cycleId: string,
    userId: string,
    amount: number,
    phoneNumber: string,
  ): Promise<{ transaction: Transaction; paymentResult: PaymentInitResult }> {
    // Récupérer le cycle pour connaître la devise
    const cycle = await this.cycleRepository.findOne({
      where: { id: cycleId },
      relations: ['tontine'],
    });

    if (!cycle) {
      throw new NotFoundException(`Cycle ${cycleId} introuvable`);
    }

    if (!cycle.tontine) {
      // Cas rare : cycle orphelin ou relation non chargée
       throw new NotFoundException(`Tontine introuvable pour le cycle ${cycleId}`);
    }

    const currency = cycle.tontine.currency || Currency.USD;

    // Génère une référence unique pour la transaction
    const reference = `LIKELEMBA-CONTRIB-${cycleId}-${userId}-${Date.now()}`;

    // Estime les frais de l'agrégateur
    const aggregatorFee = this.paymentProvider.estimateFee(amount, 'CONTRIBUTION');

    // Crée la transaction en base avec statut PENDING
    const transaction = this.transactionRepository.create({
      cycle_id: cycleId,
      user_id: userId,
      type: TransactionType.CONTRIBUTION,
      amount,
      currency: currency,
      fee_amount: 0, // Pas de frais Likelemba sur les cotisations
      aggregator_fee: aggregatorFee,
      status: TransactionStatus.PENDING,
    });

    await this.transactionRepository.save(transaction);

    // Initie le paiement via le provider
    const paymentResult = await this.paymentProvider.initiateContribution({
      amount,
      phoneNumber,
      reference,
      cycleId,
      currency: cycle?.tontine?.currency || Currency.USD,
      userId,
    });

    // Met à jour la référence du provider
    if (paymentResult.success) {
      transaction.provider_ref = paymentResult.provider_ref;
      await this.transactionRepository.save(transaction);
    }

    this.logger.log(
      `Cotisation initiée: ${amount} pour cycle ${cycleId} - Status: ${paymentResult.success ? 'OK' : 'ÉCHEC'}`,
    );

    return { transaction, paymentResult };
  }

  /**
   * Initie le versement du pot au bénéficiaire
   */
  async initiatePayout(
    cycleId: string,
    beneficiaryId: string,
    totalAmount: number,
    phoneNumber: string,
    memberCount: number,
  ): Promise<{ transaction: Transaction; paymentResult: PaymentInitResult }> {
    // Récupérer le cycle pour la devise
    const cycle = await this.cycleRepository.findOne({
      where: { id: cycleId },
      relations: ['tontine'],
    });

    // Calcule les frais Likelemba (2% si > 5 membres, sinon gratuit)
    const likelembaFee = memberCount > FREE_MEMBER_THRESHOLD
      ? Math.round(totalAmount * LIKELEMBA_FEE_RATE * 100) / 100
      : 0;

    // Estime les frais de l'agrégateur
    const aggregatorFee = this.paymentProvider.estimateFee(totalAmount, 'PAYOUT');

    // Montant net à verser
    const netAmount = totalAmount - likelembaFee - aggregatorFee;

    // Génère une référence unique
    const reference = `LIKELEMBA-PAYOUT-${cycleId}-${beneficiaryId}-${Date.now()}`;

    // Crée la transaction PAYOUT
    const payoutTransaction = this.transactionRepository.create({
      cycle_id: cycleId,
      user_id: beneficiaryId,
      type: TransactionType.PAYOUT,
      amount: netAmount,
      currency: cycle?.tontine?.currency,
      fee_amount: likelembaFee,
      aggregator_fee: aggregatorFee,
      status: TransactionStatus.PENDING,
    });

    await this.transactionRepository.save(payoutTransaction);

    // Si des frais Likelemba sont prélevés, crée une transaction FEE
    if (likelembaFee > 0) {
      const feeTransaction = this.transactionRepository.create({
        cycle_id: cycleId,
        user_id: beneficiaryId, // Associé au bénéficiaire pour traçabilité
        type: TransactionType.FEE,
        amount: likelembaFee,
        currency: cycle?.tontine?.currency,
        fee_amount: 0,
        aggregator_fee: 0,
        status: TransactionStatus.SUCCESS, // Les frais sont automatiquement validés
      });
      await this.transactionRepository.save(feeTransaction);

      this.logger.log(
        `Frais Likelemba prélevés: ${likelembaFee} (${memberCount} membres > ${FREE_MEMBER_THRESHOLD})`,
      );
    }

    // Initie le paiement via le provider
    const paymentResult = await this.paymentProvider.initiatePayout({
      amount: totalAmount,
      phoneNumber,
      reference,
      cycleId,
      beneficiaryId,
      likelembaFee,
      currency: cycle?.tontine?.currency || Currency.USD,
      aggregatorFee,
    });

    // Met à jour la référence du provider
    if (paymentResult.success) {
      payoutTransaction.provider_ref = paymentResult.provider_ref;
      await this.transactionRepository.save(payoutTransaction);
    }

    this.logger.log(
      `Payout initié: ${netAmount}$ (brut: ${totalAmount}$) pour bénéficiaire ${beneficiaryId}`,
    );

    return { transaction: payoutTransaction, paymentResult };
  }

  /**
   * Traite un webhook de confirmation de paiement
   */
  async handleWebhook(payload: any): Promise<{ success: boolean; message: string }> {
    try {
      const result: WebhookResult = await this.paymentProvider.handleWebhook(payload);

      // Recherche la transaction par référence provider
      const transaction = await this.transactionRepository.findOne({
        where: { provider_ref: result.provider_ref },
      });

      if (!transaction) {
        this.logger.warn(`Transaction non trouvée pour ref: ${result.provider_ref}`);
        return { success: false, message: 'Transaction not found' };
      }

      // Met à jour le statut de la transaction
      transaction.status = result.status === 'SUCCESS'
        ? TransactionStatus.SUCCESS
        : result.status === 'FAILED'
          ? TransactionStatus.FAILED
          : TransactionStatus.PENDING;

      await this.transactionRepository.save(transaction);

      this.logger.log(
        `Webhook traité: Transaction ${transaction.id} - Nouveau statut: ${transaction.status}`,
      );

      return { success: true, message: `Transaction updated to ${transaction.status}` };
    } catch (error) {
      this.logger.error(`Erreur webhook: ${error.message}`);
      return { success: false, message: error.message };
    }
  }

  async getUserTransactions(userId: string): Promise<Transaction[]> {
    return this.transactionRepository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
      relations: ['cycle', 'cycle.tontine'],
    });
  }

  /**
   * Estime les frais totaux pour une transaction
   */
  estimateTotalFees(
    amount: number,
    type: 'CONTRIBUTION' | 'PAYOUT',
    memberCount: number,
  ): {
    aggregatorFee: number;
    likelembaFee: number;
    totalFees: number;
    netAmount: number;
  } {
    const aggregatorFee = this.paymentProvider.estimateFee(amount, type);
    const likelembaFee = type === 'PAYOUT' && memberCount > FREE_MEMBER_THRESHOLD
      ? Math.round(amount * LIKELEMBA_FEE_RATE * 100) / 100
      : 0;
    const totalFees = aggregatorFee + likelembaFee;
    const netAmount = amount - totalFees;

    return { aggregatorFee, likelembaFee, totalFees, netAmount };
  }
}
