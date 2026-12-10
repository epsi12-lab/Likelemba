import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NOTIFICATION_PROVIDER } from '../../common/interfaces/notification-provider.interface';
import { MockNotificationProvider } from './mock-notification.provider';

@Global()
@Module({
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
  ],
  exports: [NOTIFICATION_PROVIDER],
})
export class NotificationsModule {}
