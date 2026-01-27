import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { User } from './common/entities/user.entity';
import { Tontine } from './common/entities/tontine.entity';
import { Membership } from './common/entities/membership.entity';
import { Cycle } from './common/entities/cycle.entity';
import { Transaction } from './common/entities/transaction.entity';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TontinesModule } from './modules/tontines/tontines.module';
import { CyclesModule } from './modules/cycles/cycles.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { PaymentsModule } from './modules/payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        entities: [User, Tontine, Membership, Cycle, Transaction],
        synchronize: configService.get<string>('NODE_ENV') !== 'production', // Use migrations for production
      }),
    }),
    AuthModule,
    UsersModule,
    TontinesModule,
    CyclesModule,
    TransactionsModule,
    PaymentsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
