"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentsModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const transaction_entity_1 = require("../../common/entities/transaction.entity");
const cycle_entity_1 = require("../../common/entities/cycle.entity");
const payments_service_1 = require("./payments.service");
const payments_controller_1 = require("./payments.controller");
const mock_payment_provider_1 = require("./providers/mock-payment.provider");
const auth_module_1 = require("../auth/auth.module");
let PaymentsModule = class PaymentsModule {
};
exports.PaymentsModule = PaymentsModule;
exports.PaymentsModule = PaymentsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule,
            typeorm_1.TypeOrmModule.forFeature([transaction_entity_1.Transaction, cycle_entity_1.Cycle]),
            auth_module_1.AuthModule,
        ],
        controllers: [payments_controller_1.PaymentsController],
        providers: [
            payments_service_1.PaymentsService,
            {
                provide: 'PAYMENT_PROVIDER',
                useFactory: (configService) => {
                    const provider = configService.get('PAYMENT_PROVIDER', 'mock');
                    switch (provider) {
                        case 'flexpay':
                            throw new Error('FlexPay provider not implemented yet');
                        case 'paydunya':
                            throw new Error('PayDunya provider not implemented yet');
                        case 'mock':
                        default:
                            return new mock_payment_provider_1.MockPaymentProvider();
                    }
                },
                inject: [config_1.ConfigService],
            },
        ],
        exports: [payments_service_1.PaymentsService, 'PAYMENT_PROVIDER'],
    })
], PaymentsModule);
//# sourceMappingURL=payments.module.js.map