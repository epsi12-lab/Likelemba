import { join } from 'path';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

// Polyfill pour Node.js 18 (NestJS 11 compat)
if (typeof global.crypto === 'undefined' || !global.crypto.randomUUID) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const crypto = require('crypto');
  if (typeof global.crypto === 'undefined') {
    Object.defineProperty(global, 'crypto', {
      value: {
        getRandomValues: (arr: any) => crypto.randomBytes(arr.length),
        randomUUID: () => crypto.randomUUID(),
      },
      writable: true,
      configurable: true,
    });
  } else {
    (global.crypto as any).randomUUID = () => crypto.randomUUID();
  }
}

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
import { PaymentsModule } from './modules/payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minute
        limit: 30, // 30 requêtes / minute / IP par défaut
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbUrl = configService.get<string>('DATABASE_URL');
        const isProduction = configService.get<string>('NODE_ENV') === 'production';
        // En production, le schéma est géré exclusivement par les migrations
        // (npm run migration:run) : synchronize risquerait de modifier/perdre
        // des données sur un simple changement d'entité. En dev/test, on
        // garde synchronize pour la vélocité.
        const migrations = [__dirname + '/migrations/*.{ts,js}'];

        if (dbUrl) {
          return {
            type: 'postgres',
            url: dbUrl,
            entities: [User, Tontine, Membership, Cycle, Transaction],
            synchronize: !isProduction,
            migrations,
            migrationsRun: isProduction,
            ssl: isProduction ? { rejectUnauthorized: false } : false,
          };
        }

        return {
          type: 'postgres',
          host: configService.get<string>('DB_HOST'),
          port: configService.get<number>('DB_PORT'),
          username: configService.get<string>('DB_USERNAME'),
          password: configService.get<string>('DB_PASSWORD'),
          database: configService.get<string>('DB_NAME'),
          entities: [User, Tontine, Membership, Cycle, Transaction],
          synchronize: !isProduction,
          migrations,
          migrationsRun: isProduction,
        };
      },
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
    }),
    AuthModule,
    UsersModule,
    TontinesModule,
    CyclesModule,
    PaymentsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
