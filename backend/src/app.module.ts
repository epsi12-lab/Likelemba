import { join } from 'path';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { buildDatabaseOptions } from './config/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { BackofficeModule } from './modules/backoffice/backoffice.module';
import { UsersModule } from './modules/users/users.module';
import { TontinesModule } from './modules/tontines/tontines.module';
import { CyclesModule } from './modules/cycles/cycles.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ActivityModule } from './modules/activity/activity.module';
import { StorageModule } from './modules/storage/storage.module';
import { ReliabilityModule } from './modules/reliability/reliability.service';
import { SwapsModule } from './modules/swaps/swaps.module';
import { DeclarationsModule } from './modules/declarations/declarations.module';

/**
 * Mode de paiement. « declarative » (défaut) : l'argent ne passe jamais par
 * Likelemba, les membres déclarent leurs versements. « integrated » réactive
 * l'ancien module de paiement par agrégateur, réservé à un pays et un
 * partenaire agréé (voir docs/evolution/etape-3-inventaire.md).
 */
// Fonction appelée dans la liste des imports, après ConfigModule.forRoot :
// le fichier .env est alors déjà chargé.
const paymentModules = () =>
  process.env.PAYMENT_MODE === 'integrated' ? [PaymentsModule] : [];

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
      useFactory: () => buildDatabaseOptions(process.env),
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      // Les chemins commençant par un point sont refusés par défaut ; il faut
      // les autoriser pour servir /.well-known/security.txt (RFC 9116).
      // Le dossier public ne contient aucun autre fichier caché.
      serveStaticOptions: { dotfiles: 'allow' },
    }),
    NotificationsModule,
    AuthModule,
    BackofficeModule,
    UsersModule,
    TontinesModule,
    CyclesModule,
    StorageModule,
    ReliabilityModule,
    ActivityModule,
    DeclarationsModule,
    SwapsModule,
    ...paymentModules(),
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
