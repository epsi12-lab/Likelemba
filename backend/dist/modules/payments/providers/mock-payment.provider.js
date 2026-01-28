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
let MockPaymentProvider = MockPaymentProvider_1 = class MockPaymentProvider {
    logger = new common_1.Logger(MockPaymentProvider_1.name);
    successRate = 1.0;
    fixedFee = 2.0;
    collectFeeRate = 0.02;
    payoutFeeRate = 0.025;
    async initiateContribution(params) {
        this.logger.log(`[MOCK] Initiation cotisation: ${params.amount}$ de ${params.phoneNumber}`);
        if (process.env.NODE_ENV !== 'test') {
            await this.simulateNetworkDelay();
        }
        const mockRef = this.generateMockReference('CONTRIB');
        const isSuccess = Math.random() < this.successRate;
        const result = {
            success: isSuccess,
            provider_ref: mockRef,
            message: isSuccess
                ? `[MOCK] Cotisation de ${params.amount}$ initiée avec succès`
                : `[MOCK] Échec simulé de la cotisation`,
            estimated_fee: this.estimateFee(params.amount, 'CONTRIBUTION'),
        };
        this.logger.log(`[MOCK] Résultat cotisation: ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - Ref: ${mockRef}`);
        return result;
    }
    async initiatePayout(params) {
        const netAmount = params.amount - params.likelembaFee - params.aggregatorFee;
        this.logger.log(`[MOCK] Initiation payout: ${netAmount}$ (brut: ${params.amount}$) vers ${params.phoneNumber}`);
        this.logger.log(`[MOCK] Détail: Frais Likelemba: ${params.likelembaFee}$, Frais agrégateur: ${params.aggregatorFee}$`);
        if (process.env.NODE_ENV !== 'test') {
            await this.simulateNetworkDelay();
        }
        const mockRef = this.generateMockReference('PAYOUT');
        const isSuccess = Math.random() < this.successRate;
        const result = {
            success: isSuccess,
            provider_ref: mockRef,
            message: isSuccess
                ? `[MOCK] Versement de ${netAmount}$ initié avec succès vers ${params.phoneNumber}`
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
        const result = {
            transactionId,
            status: status,
            provider_ref: providerRef,
            amount,
            fee: payload.fee || 0,
        };
        this.logger.log(`[MOCK] Webhook traité: Transaction ${transactionId} - Status: ${status}`);
        return result;
    }
    estimateFee(amount, type) {
        if (process.env.NODE_ENV === 'test') {
            return this.fixedFee;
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