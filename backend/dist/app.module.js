"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const path_1 = require("path");
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const serve_static_1 = require("@nestjs/serve-static");
const schedule_1 = require("@nestjs/schedule");
if (typeof global.crypto === 'undefined' || !global.crypto.randomUUID) {
    const crypto = require('crypto');
    if (typeof global.crypto === 'undefined') {
        Object.defineProperty(global, 'crypto', {
            value: {
                getRandomValues: (arr) => crypto.randomBytes(arr.length),
                randomUUID: () => crypto.randomUUID(),
            },
            writable: true,
            configurable: true,
        });
    }
    else {
        global.crypto.randomUUID = () => crypto.randomUUID();
    }
}
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const user_entity_1 = require("./common/entities/user.entity");
const tontine_entity_1 = require("./common/entities/tontine.entity");
const membership_entity_1 = require("./common/entities/membership.entity");
const cycle_entity_1 = require("./common/entities/cycle.entity");
const transaction_entity_1 = require("./common/entities/transaction.entity");
const auth_module_1 = require("./modules/auth/auth.module");
const users_module_1 = require("./modules/users/users.module");
const tontines_module_1 = require("./modules/tontines/tontines.module");
const cycles_module_1 = require("./modules/cycles/cycles.module");
const transactions_module_1 = require("./modules/transactions/transactions.module");
const payments_module_1 = require("./modules/payments/payments.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
            }),
            schedule_1.ScheduleModule.forRoot(),
            typeorm_1.TypeOrmModule.forRootAsync({
                imports: [config_1.ConfigModule],
                inject: [config_1.ConfigService],
                useFactory: (configService) => {
                    const dbUrl = configService.get('DATABASE_URL');
                    if (dbUrl) {
                        return {
                            type: 'postgres',
                            url: dbUrl,
                            entities: [user_entity_1.User, tontine_entity_1.Tontine, membership_entity_1.Membership, cycle_entity_1.Cycle, transaction_entity_1.Transaction],
                            synchronize: true,
                            ssl: configService.get('NODE_ENV') === 'production' ? { rejectUnauthorized: false } : false,
                        };
                    }
                    return {
                        type: 'postgres',
                        host: configService.get('DB_HOST'),
                        port: configService.get('DB_PORT'),
                        username: configService.get('DB_USERNAME'),
                        password: configService.get('DB_PASSWORD'),
                        database: configService.get('DB_NAME'),
                        entities: [user_entity_1.User, tontine_entity_1.Tontine, membership_entity_1.Membership, cycle_entity_1.Cycle, transaction_entity_1.Transaction],
                        synchronize: true,
                    };
                },
            }),
            serve_static_1.ServeStaticModule.forRoot({
                rootPath: (0, path_1.join)(__dirname, '..', 'public'),
            }),
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            tontines_module_1.TontinesModule,
            cycles_module_1.CyclesModule,
            transactions_module_1.TransactionsModule,
            payments_module_1.PaymentsModule,
        ],
        controllers: [app_controller_1.AppController],
        providers: [app_service_1.AppService],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map