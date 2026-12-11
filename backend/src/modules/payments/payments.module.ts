import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from '../../common/entities/transaction.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Membership } from '../../common/entities/membership.entity';
import { User } from '../../common/entities/user.entity';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { MockPaymentProvider } from './providers/mock-payment.provider';
import { AuthModule } from '../auth/auth.module';
import { CyclesModule } from '../cycles/cycles.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Transaction, Cycle, Membership, User]),
    AuthModule,
    CyclesModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    {
      provide: 'PAYMENT_PROVIDER',
      useFactory: (configService: ConfigService) => {
        const provider = configService.get<string>('PAYMENT_PROVIDER', 'mock');

        switch (provider) {
          case 'flexpay':
            // TODO: Implémenter FlexPayProvider
            // return new FlexPayProvider(configService);
            throw new Error('FlexPay provider not implemented yet');
          case 'paydunya':
            // TODO: Implémenter PayDunyaProvider
            // return new PayDunyaProvider(configService);
            throw new Error('PayDunya provider not implemented yet');
          case 'mock':
          default:
            return new MockPaymentProvider();
        }
      },
      inject: [ConfigService],
    },
  ],
  exports: [PaymentsService, 'PAYMENT_PROVIDER'],
})
export class PaymentsModule {}
