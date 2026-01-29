"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var MockPaymentProvider_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockPaymentProvider = void 0;
const common_1 = require("@nestjs/common");
const tontine_entity_1 = require("../../../common/entities/tontine.entity");
let MockPaymentProvider = MockPaymentProvider_1 = class MockPaymentProvider {
    logger = new common_1.Logger(MockPaymentProvider_1.name);
    successRate = 1.0;
    fixedFee = 2.0;
    fixedFeeCDF = 500.0;
    collectFeeRate = 0.02;
    payoutFeeRate = 0.025;
    async initiateContribution(params) {
        const symbol = params.currency === tontine_entity_1.Currency.CDF ? 'CDF' : '$';
        this.logger.log(`[MOCK] Initiation cotisation: ${params.amount}${symbol} de ${params.phoneNumber}`);
        if (process.env.NODE_ENV !== 'test') {
            await this.simulateNetworkDelay();
        }
        const mockRef = this.generateMockReference('CONTRIB');
        const isSuccess = Math.random() < this.successRate;
        const result = {
            success: isSuccess,
            provider_ref: mockRef,
            message: isSuccess
                ? `[MOCK] Cotisation de ${params.amount}${symbol} initiée avec succès`
                : `[MOCK] Échec simulé de la cotisation`,
            estimated_fee: this.estimateFee(params.amount, 'CONTRIBUTION', params.currency),
        };
        this.logger.log(`[MOCK] Résultat cotisation: ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - Ref: ${mockRef}`);
        return result;
    }
    async initiatePayout(params) {
        const netAmount = params.amount - params.likelembaFee - params.aggregatorFee;
        const symbol = params.currency === tontine_entity_1.Currency.CDF ? 'CDF' : '$';
        this.logger.log(`[MOCK] Initiation payout: ${netAmount}${symbol} (brut: ${params.amount}${symbol}) vers ${params.phoneNumber}`);
        this.logger.log(`[MOCK] Détail: Frais Likelemba: ${params.likelembaFee}${symbol}, Frais agrégateur: ${params.aggregatorFee}${symbol}`);
        if (process.env.NODE_ENV !== 'test') {
            await this.simulateNetworkDelay();
        }
        const mockRef = this.generateMockReference('PAYOUT');
        const isSuccess = Math.random() < this.successRate;
        const result = {
            success: isSuccess,
            provider_ref: mockRef,
            message: isSuccess
                ? `[MOCK] Versement de ${netAmount}${symbol} initié avec succès vers ${params.phoneNumber}`
                : `[MOCK] Échec simulé du versement`,
            estimated_fee: params.aggregatorFee,
        };
        this.logger.log(`[MOCK] Résultat payout: ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - Ref: ${mockRef}`);
        return result;
    }
    async handleWebhook(payload) {
        this.logger.log(`[MOCK] Webhook reçu: ${JSON.stringify(payload)}`);
        const transactionId = payload.transaction_id || payload.transactionId;
        const providerRef = payload.provider_ref || payload.reference;
        const status = payload.status || 'SUCCESS';
        const amount = payload.amount || 0;
        const currency = payload.currency || tontine_entity_1.Currency.USD;
        const result = {
            transactionId,
            status: status,
            provider_ref: providerRef,
            amount,
            currency: currency,
            fee: payload.fee || 0,
        };
        this.logger.log(`[MOCK] Webhook traité: Transaction ${transactionId} (${amount}${currency === tontine_entity_1.Currency.CDF ? 'CDF' : '$'}) - Status: ${status}`);
        return result;
    }
    estimateFee(amount, type, currency = tontine_entity_1.Currency.USD) {
        if (process.env.NODE_ENV === 'test') {
            return currency === tontine_entity_1.Currency.CDF ? this.fixedFeeCDF : this.fixedFee;
        }
        const rate = type === 'CONTRIBUTION' ? this.collectFeeRate : this.payoutFeeRate;
        const fee = Math.round(amount * rate * 100) / 100;
        return fee;
    }
    generateMockReference(prefix) {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 9).toUpperCase();
        return `MOCK-${prefix}-${timestamp}-${random}`;
    }
    async simulateNetworkDelay() {
        const delay = Math.floor(Math.random() * 1500) + 500;
        await new Promise((resolve) => setTimeout(resolve, delay));
    }
};
exports.MockPaymentProvider = MockPaymentProvider;
exports.MockPaymentProvider = MockPaymentProvider = MockPaymentProvider_1 = __decorate([
    (0, common_1.Injectable)()
], MockPaymentProvider);
//# sourceMappingURL=mock-payment.provider.js.map