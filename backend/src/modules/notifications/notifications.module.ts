import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NOTIFICATION_PROVIDER } from '../../common/interfaces/notification-provider.interface';
import { Cycle } from '../../common/entities/cycle.entity';
import { Declaration } from '../../common/entities/declaration.entity';
import { DeviceToken } from '../../common/entities/device-token.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Notification } from '../../common/entities/notification.entity';
import { User } from '../../common/entities/user.entity';
import { MockNotificationProvider } from './mock-notification.provider';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { FcmPushSender, LogPushSender, PUSH_SENDER } from './push-sender';
import { RemindersService } from './reminders.service';

/**
 * Notifications : codes à usage unique (SMS/WhatsApp, NOTIFICATION_PROVIDER),
 * centre de notifications, push (PUSH_PROVIDER) et rappels.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      DeviceToken,
      User,
      Membership,
      Cycle,
      Declaration,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    {
      provide: NOTIFICATION_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('NOTIFICATION_PROVIDER', 'mock');
        switch (provider) {
          // Prestataires réels à brancher ici (WhatsApp Business, SMS) :
          // voir ROADMAP.md, section 5ter.
          case 'mock':
            return new MockNotificationProvider();
          default:
            throw new Error(
              `NOTIFICATION_PROVIDER inconnu ou non implémenté : ${provider}`,
            );
        }
      },
    },
    {
      provide: PUSH_SENDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('PUSH_PROVIDER', 'log');
        if (provider === 'fcm') {
          const account = config.get<string>('FIREBASE_SERVICE_ACCOUNT');
          if (!account) {
            throw new Error(
              'PUSH_PROVIDER=fcm exige FIREBASE_SERVICE_ACCOUNT (JSON du compte de service, en base64)',
            );
          }
          return new FcmPushSender(account);
        }
        if (provider !== 'log') {
          throw new Error(`PUSH_PROVIDER inconnu : ${provider}`);
        }
        if (config.get<string>('NODE_ENV') === 'production') {
          new Logger('Push').warn(
            'Push désactivé (PUSH_PROVIDER=log) : seul le centre de notifications est alimenté',
          );
        }
        return new LogPushSender();
      },
    },
    NotificationsService,
    RemindersService,
  ],
  exports: [NOTIFICATION_PROVIDER, NotificationsService],
})
export class NotificationsModule {}
