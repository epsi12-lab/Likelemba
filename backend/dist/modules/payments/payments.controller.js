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
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentsController = void 0;
const common_1 = require("@nestjs/common");
const payments_service_1 = require("./payments.service");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const auth_service_1 = require("../auth/auth.service");
let PaymentsController = class PaymentsController {
    paymentsService;
    authService;
    constructor(paymentsService, authService) {
        this.paymentsService = paymentsService;
        this.authService = authService;
    }
    async initiateContribution(req, body) {
        const { cycleId, userId, amount, phoneNumber, pin } = body;
        const isPinValid = await this.authService.validatePin(req.user.id, pin);
        if (!isPinValid) {
            throw new common_1.UnauthorizedException('PIN invalide');
        }
        const result = await this.paymentsService.initiateContribution(cycleId, userId, amount, phoneNumber);
        return {
            success: result.paymentResult.success,
            message: result.paymentResult.message,
            transaction: {
                id: result.transaction.id,
                amount: result.transaction.amount,
                status: result.transaction.status,
                provider_ref: result.transaction.provider_ref,
                aggregator_fee: result.transaction.aggregator_fee,
            },
        };
    }
    async initiatePayout(req, body) {
        const { cycleId, beneficiaryId, totalAmount, phoneNumber, memberCount, pin } = body;
        const isPinValid = await this.authService.validatePin(req.user.id, pin);
        if (!isPinValid) {
            throw new common_1.UnauthorizedException('PIN invalide');
        }
        const result = await this.paymentsService.initiatePayout(cycleId, beneficiaryId, totalAmount, phoneNumber, memberCount);
        return {
            success: result.paymentResult.success,
            message: result.paymentResult.message,
            transaction: {
                id: result.transaction.id,
                amount: result.transaction.amount,
                fee_amount: result.transaction.fee_amount,
                aggregator_fee: result.transaction.aggregator_fee,
                status: result.transaction.status,
                provider_ref: result.transaction.provider_ref,
            },
        };
    }
    async handleWebhook(payload) {
        const result = await this.paymentsService.handleWebhook(payload);
        return result;
    }
    estimateFees(amount, type, memberCount) {
        const fees = this.paymentsService.estimateTotalFees(parseFloat(amount), type, parseInt(memberCount, 10));
        return {
            amount: parseFloat(amount),
            type,
            memberCount: parseInt(memberCount, 10),
            fees: {
                aggregator: fees.aggregatorFee,
                likelemba: fees.likelembaFee,
                total: fees.totalFees,
            },
            netAmount: fees.netAmount,
        };
    }
    async getMyTransactions(req) {
        return this.paymentsService.getUserTransactions(req.user.id);
    }
};
exports.PaymentsController = PaymentsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)('contribute'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "initiateContribution", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)('payout'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "initiatePayout", null);
__decorate([
    (0, common_1.Post)('webhook'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "handleWebhook", null);
__decorate([
    (0, common_1.Get)('estimate-fees'),
    __param(0, (0, common_1.Query)('amount')),
    __param(1, (0, common_1.Query)('type')),
    __param(2, (0, common_1.Query)('memberCount')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "estimateFees", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('my-transactions'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "getMyTransactions", null);
exports.PaymentsController = PaymentsController = __decorate([
    (0, common_1.Controller)('payments'),
    __metadata("design:paramtypes", [payments_service_1.PaymentsService,
        auth_service_1.AuthService])
], PaymentsController);
//# sourceMappingURL=payments.controller.js.map