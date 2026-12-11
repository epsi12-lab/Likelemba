import { OtpPurpose } from '../entities/user.entity';

export const NOTIFICATION_PROVIDER = 'NOTIFICATION_PROVIDER';

/**
 * Canal d'envoi des messages transactionnels (SMS, WhatsApp...).
 * Même principe que IPaymentProvider : le code métier ne dépend que de cette
 * interface, le prestataire réel se branche dans NotificationsModule.
 */
export interface INotificationProvider {
  /** Indique si les messages atteignent réellement le destinataire. */
  readonly deliversMessages: boolean;

  /** Envoie un code à usage unique au numéro donné. */
  sendOtp(
    phoneNumber: string,
    code: string,
    purpose: OtpPurpose,
  ): Promise<void>;
}
