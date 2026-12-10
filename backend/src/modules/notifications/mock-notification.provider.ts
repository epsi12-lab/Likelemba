import { Injectable, Logger } from '@nestjs/common';
import { INotificationProvider } from '../../common/interfaces/notification-provider.interface';
import { OtpPurpose } from '../../common/entities/user.entity';
import { maskPhone } from '../../common/utils/mask';

/**
 * Prestataire simulé : n'envoie rien. Il journalise l'envoi SANS le code et
 * avec un numéro masqué (constat C3 de l'audit : un code en clair dans les
 * logs permet à quiconque lit les logs de prendre le contrôle d'un compte).
 */
@Injectable()
export class MockNotificationProvider implements INotificationProvider {
  readonly deliversMessages = false;
  private readonly logger = new Logger(MockNotificationProvider.name);

  sendOtp(
    phoneNumber: string,
    _code: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    this.logger.log(
      `[MOCK] Code ${purpose} généré pour ${maskPhone(phoneNumber)} (non envoyé, aucun prestataire configuré)`,
    );
    return Promise.resolve();
  }
}
