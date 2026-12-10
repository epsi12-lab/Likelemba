import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../../common/entities/transaction.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { Currency } from '../../common/entities/tontine.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { CyclesService } from '../cycles/cycles.service';
import type {
  IPaymentProvider,
  PaymentInitResult,
  WebhookResult,
} from '../../common/interfaces/payment-provider.interface';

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
    @InjectRepository(Membership)
    private readonly membershipRepository: Repository<Membership>,
    @Inject('PAYMENT_PROVIDER')
    private readonly paymentProvider: IPaymentProvider,
    private readonly cyclesService: CyclesService,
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
      throw new NotFoundException(
        `Tontine introuvable pour le cycle ${cycleId}`,
      );
    }

    // L'appelant doit être membre de la tontine concernée par ce cycle
    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: cycle.tontine_id, user_id: userId },
    });
    if (!membership) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }

    // Le bénéficiaire du cycle ne cotise pas à son propre tour : le montant
    // à verser au bénéficiaire (calculé plus bas dans initiatePayout) doit
    // toujours rester exactement la somme des cotisations des AUTRES
    // membres, jamais une auto-cotisation qui gonflerait artificiellement
    // le pot qu'il reçoit lui-même.
    if (cycle.beneficiary_id === userId) {
      throw new BadRequestException(
        'Le bénéficiaire du cycle ne cotise pas pour son propre tour',
      );
    }

    // Le montant doit correspondre exactement à la cotisation attendue
    const expectedAmount = Number(cycle.tontine.amount_per_member);
    if (Number(amount) !== expectedAmount) {
      throw new BadRequestException(
        `Le montant de la cotisation doit être de ${expectedAmount}`,
      );
    }

    // Empêche une double cotisation pour le même cycle
    const existingContribution = await this.transactionRepository.findOne({
      where: {
        cycle_id: cycleId,
        user_id: userId,
        type: TransactionType.CONTRIBUTION,
      },
    });
    if (
      existingContribution &&
      existingContribution.status !== TransactionStatus.FAILED
    ) {
      throw new BadRequestException('Vous avez déjà cotisé pour ce cycle');
    }

    const currency = cycle.tontine.currency || Currency.USD;

    // Génère une référence unique pour la transaction
    const reference = `LIKELEMBA-CONTRIB-${cycleId}-${userId}-${Date.now()}`;

    // Estime les frais de l'agrégateur
    const aggregatorFee = this.paymentProvider.estimateFee(
      amount,
      'CONTRIBUTION',
    );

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
   * Initie le versement du pot au bénéficiaire.
   * Le montant, le bénéficiaire et le numéro de destination sont toujours
   * recalculés côté serveur : on ne fait jamais confiance au client pour ces
   * valeurs sur une opération financière irréversible.
   */
  async initiatePayout(
    cycleId: string,
    requesterId: string,
  ): Promise<{ transaction: Transaction; paymentResult: PaymentInitResult }> {
    const cycle = await this.cycleRepository.findOne({
      where: { id: cycleId },
      relations: ['tontine', 'beneficiary'],
    });

    if (!cycle || !cycle.tontine) {
      throw new NotFoundException(`Cycle ${cycleId} introuvable`);
    }

    if (cycle.status === CycleStatus.PAID) {
      throw new BadRequestException('Ce cycle a déjà été versé');
    }

    // Seul l'admin de la tontine peut déclencher le versement
    const adminMembership = await this.membershipRepository.findOne({
      where: {
        tontine_id: cycle.tontine_id,
        user_id: requesterId,
        role: MembershipRole.ADMIN,
      },
    });
    if (!adminMembership) {
      throw new ForbiddenException(
        "Seul l'administrateur de la tontine peut déclencher le versement",
      );
    }

    const beneficiaryId = cycle.beneficiary_id;
    const phoneNumber = cycle.beneficiary?.phone_number;
    if (!phoneNumber) {
      throw new NotFoundException(
        'Numéro de téléphone du bénéficiaire introuvable',
      );
    }

    const memberCount = await this.membershipRepository.count({
      where: { tontine_id: cycle.tontine_id },
    });
    // Le bénéficiaire du cycle ne cotise pas à son propre tour (cf. UI mobile) :
    // seuls les autres membres doivent avoir payé avant de pouvoir verser le pot.
    const expectedContributors = Math.max(memberCount - 1, 0);

    // Montant réellement collecté : somme des cotisations SUCCESS de ce cycle,
    // jamais un montant fourni par le client.
    const { sum, count } = await this.transactionRepository
      .createQueryBuilder('t')
      .select('SUM(t.amount)', 'sum')
      .addSelect('COUNT(t.id)', 'count')
      .where('t.cycle_id = :cycleId', { cycleId })
      .andWhere('t.type = :type', { type: TransactionType.CONTRIBUTION })
      .andWhere('t.status = :status', { status: TransactionStatus.SUCCESS })
      .getRawOne();
    const totalAmount = Number(sum) || 0;
    const contributorsCount = Number(count) || 0;

    if (contributorsCount < expectedContributors) {
      throw new BadRequestException(
        `Toutes les cotisations n'ont pas encore été validées (${contributorsCount}/${expectedContributors} membres). Versement impossible tant que tout le monde n'a pas payé.`,
      );
    }

    if (totalAmount <= 0) {
      throw new BadRequestException(
        'Aucune cotisation validée pour ce cycle, versement impossible',
      );
    }

    // Calcule les frais Likelemba (2% si > 4 membres, sinon gratuit)
    const likelembaFee =
      memberCount > FREE_MEMBER_THRESHOLD
        ? Math.round(totalAmount * LIKELEMBA_FEE_RATE * 100) / 100
        : 0;

    // Estime les frais de l'agrégateur
    const aggregatorFee = this.paymentProvider.estimateFee(
      totalAmount,
      'PAYOUT',
    );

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

    // Met à jour la référence du provider et clôture le cycle
    if (paymentResult.success) {
      payoutTransaction.provider_ref = paymentResult.provider_ref;
      await this.transactionRepository.save(payoutTransaction);

      cycle.status = CycleStatus.PAID;
      await this.cycleRepository.save(cycle);

      await this.cyclesService.advanceCycle(cycle.tontine_id);
    }

    this.logger.log(
      `Payout initié: ${netAmount}$ (brut: ${totalAmount}$) pour bénéficiaire ${beneficiaryId}`,
    );

    return { transaction: payoutTransaction, paymentResult };
  }

  /**
   * Traite un webhook de confirmation de paiement
   */
  async handleWebhook(
    payload: any,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const result: WebhookResult =
        await this.paymentProvider.handleWebhook(payload);

      // Recherche la transaction par référence provider
      const transaction = await this.transactionRepository.findOne({
        where: { provider_ref: result.provider_ref },
      });

      if (!transaction) {
        this.logger.warn(
          `Transaction non trouvée pour ref: ${result.provider_ref}`,
        );
        return { success: false, message: 'Transaction not found' };
      }

      // Met à jour le statut de la transaction
      transaction.status =
        result.status === 'SUCCESS'
          ? TransactionStatus.SUCCESS
          : result.status === 'FAILED'
            ? TransactionStatus.FAILED
            : TransactionStatus.PENDING;

      await this.transactionRepository.save(transaction);

      this.logger.log(
        `Webhook traité: Transaction ${transaction.id} - Nouveau statut: ${transaction.status}`,
      );

      return {
        success: true,
        message: `Transaction updated to ${transaction.status}`,
      };
    } catch (error) {
      this.logger.error(`Erreur webhook: ${error.message}`, error.stack);
      return {
        success: false,
        message: 'Erreur lors du traitement du webhook',
      };
    }
  }

  async getUserTransactions(
    userId: string,
    options: { page?: number; limit?: number; year?: number } = {},
  ): Promise<{
    data: Transaction[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = options.page && options.page > 0 ? options.page : 1;
    const limit =
      options.limit && options.limit > 0 ? Math.min(options.limit, 100) : 100;

    const qb = this.transactionRepository
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.cycle', 'cycle')
      .leftJoinAndSelect('cycle.tontine', 'tontine')
      .where('t.user_id = :userId', { userId });

    if (options.year) {
      qb.andWhere('EXTRACT(YEAR FROM t.created_at) = :year', {
        year: options.year,
      });
    }

    qb.orderBy('t.created_at', 'DESC');

    const total = await qb.getCount();
    const data = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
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
    const likelembaFee =
      type === 'PAYOUT' && memberCount > FREE_MEMBER_THRESHOLD
        ? Math.round(amount * LIKELEMBA_FEE_RATE * 100) / 100
        : 0;
    const totalFees = aggregatorFee + likelembaFee;
    const netAmount = amount - totalFees;

    return { aggregatorFee, likelembaFee, totalFees, netAmount };
  }
}
