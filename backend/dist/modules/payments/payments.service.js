"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var PaymentsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const transaction_entity_1 = require("../../common/entities/transaction.entity");
const cycle_entity_1 = require("../../common/entities/cycle.entity");
const tontine_entity_1 = require("../../common/entities/tontine.entity");
const LIKELEMBA_FEE_RATE = 0.02;
const FREE_MEMBER_THRESHOLD = 4;
let PaymentsService = PaymentsService_1 = class PaymentsService {
    transactionRepository;
    cycleRepository;
    paymentProvider;
    logger = new common_1.Logger(PaymentsService_1.name);
    constructor(transactionRepository, cycleRepository, paymentProvider) {
        this.transactionRepository = transactionRepository;
        this.cycleRepository = cycleRepository;
        this.paymentProvider = paymentProvider;
    }
    async initiateContribution(cycleId, userId, amount, phoneNumber) {
        const cycle = await this.cycleRepository.findOne({
            where: { id: cycleId },
            relations: ['tontine'],
        });
        if (!cycle) {
            throw new common_1.NotFoundException(`Cycle ${cycleId} introuvable`);
        }
        if (!cycle.tontine) {
            throw new common_1.NotFoundException(`Tontine introuvable pour le cycle ${cycleId}`);
        }
        const currency = cycle.tontine.currency || tontine_entity_1.Currency.USD;
        const reference = `LIKELEMBA-CONTRIB-${cycleId}-${userId}-${Date.now()}`;
        const aggregatorFee = this.paymentProvider.estimateFee(amount, 'CONTRIBUTION');
        const transaction = this.transactionRepository.create({
            cycle_id: cycleId,
            user_id: userId,
            type: transaction_entity_1.TransactionType.CONTRIBUTION,
            amount,
            currency: currency,
            fee_amount: 0,
            aggregator_fee: aggregatorFee,
            status: transaction_entity_1.TransactionStatus.PENDING,
        });
        await this.transactionRepository.save(transaction);
        const paymentResult = await this.paymentProvider.initiateContribution({
            amount,
            phoneNumber,
            reference,
            cycleId,
            currency: cycle?.tontine?.currency || tontine_entity_1.Currency.USD,
            userId,
        });
        if (paymentResult.success) {
            transaction.provider_ref = paymentResult.provider_ref;
            await this.transactionRepository.save(transaction);
        }
        this.logger.log(`Cotisation initiée: ${amount} pour cycle ${cycleId} - Status: ${paymentResult.success ? 'OK' : 'ÉCHEC'}`);
        return { transaction, paymentResult };
    }
    async initiatePayout(cycleId, beneficiaryId, totalAmount, phoneNumber, memberCount) {
        const cycle = await this.cycleRepository.findOne({
            where: { id: cycleId },
            relations: ['tontine'],
        });
        const likelembaFee = memberCount > FREE_MEMBER_THRESHOLD
            ? Math.round(totalAmount * LIKELEMBA_FEE_RATE * 100) / 100
            : 0;
        const aggregatorFee = this.paymentProvider.estimateFee(totalAmount, 'PAYOUT');
        const netAmount = totalAmount - likelembaFee - aggregatorFee;
        const reference = `LIKELEMBA-PAYOUT-${cycleId}-${beneficiaryId}-${Date.now()}`;
        const payoutTransaction = this.transactionRepository.create({
            cycle_id: cycleId,
            user_id: beneficiaryId,
            type: transaction_entity_1.TransactionType.PAYOUT,
            amount: netAmount,
            currency: cycle?.tontine?.currency,
            fee_amount: likelembaFee,
            aggregator_fee: aggregatorFee,
            status: transaction_entity_1.TransactionStatus.PENDING,
        });
        await this.transactionRepository.save(payoutTransaction);
        if (likelembaFee > 0) {
            const feeTransaction = this.transactionRepository.create({
                cycle_id: cycleId,
                user_id: beneficiaryId,
                type: transaction_entity_1.TransactionType.FEE,
                amount: likelembaFee,
                currency: cycle?.tontine?.currency,
                fee_amount: 0,
                aggregator_fee: 0,
                status: transaction_entity_1.TransactionStatus.SUCCESS,
            });
            await this.transactionRepository.save(feeTransaction);
            this.logger.log(`Frais Likelemba prélevés: ${likelembaFee} (${memberCount} membres > ${FREE_MEMBER_THRESHOLD})`);
        }
        const paymentResult = await this.paymentProvider.initiatePayout({
            amount: totalAmount,
            phoneNumber,
            reference,
            cycleId,
            beneficiaryId,
            likelembaFee,
            currency: cycle?.tontine?.currency || tontine_entity_1.Currency.USD,
            aggregatorFee,
        });
        if (paymentResult.success) {
            payoutTransaction.provider_ref = paymentResult.provider_ref;
            await this.transactionRepository.save(payoutTransaction);
        }
        this.logger.log(`Payout initié: ${netAmount}$ (brut: ${totalAmount}$) pour bénéficiaire ${beneficiaryId}`);
        return { transaction: payoutTransaction, paymentResult };
    }
    async handleWebhook(payload) {
        try {
            const result = await this.paymentProvider.handleWebhook(payload);
            const transaction = await this.transactionRepository.findOne({
                where: { provider_ref: result.provider_ref },
            });
            if (!transaction) {
                this.logger.warn(`Transaction non trouvée pour ref: ${result.provider_ref}`);
                return { success: false, message: 'Transaction not found' };
            }
            transaction.status = result.status === 'SUCCESS'
                ? transaction_entity_1.TransactionStatus.SUCCESS
                : result.status === 'FAILED'
                    ? transaction_entity_1.TransactionStatus.FAILED
                    : transaction_entity_1.TransactionStatus.PENDING;
            await this.transactionRepository.save(transaction);
            this.logger.log(`Webhook traité: Transaction ${transaction.id} - Nouveau statut: ${transaction.status}`);
            return { success: true, message: `Transaction updated to ${transaction.status}` };
        }
        catch (error) {
            this.logger.error(`Erreur webhook: ${error.message}`);
            return { success: false, message: error.message };
        }
    }
    async getUserTransactions(userId) {
        return this.transactionRepository.find({
            where: { user_id: userId },
            order: { created_at: 'DESC' },
            relations: ['cycle', 'cycle.tontine'],
        });
    }
    estimateTotalFees(amount, type, memberCount) {
        const aggregatorFee = this.paymentProvider.estimateFee(amount, type);
        const likelembaFee = type === 'PAYOUT' && memberCount > FREE_MEMBER_THRESHOLD
            ? Math.round(amount * LIKELEMBA_FEE_RATE * 100) / 100
            : 0;
        const totalFees = aggregatorFee + likelembaFee;
        const netAmount = amount - totalFees;
        return { aggregatorFee, likelembaFee, totalFees, netAmount };
    }
};
exports.PaymentsService = PaymentsService;
exports.PaymentsService = PaymentsService = PaymentsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(transaction_entity_1.Transaction)),
    __param(1, (0, typeorm_1.InjectRepository)(cycle_entity_1.Cycle)),
    __param(2, (0, common_1.Inject)('PAYMENT_PROVIDER')),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository, Object])
], PaymentsService);
//# sourceMappingURL=payments.service.js.map