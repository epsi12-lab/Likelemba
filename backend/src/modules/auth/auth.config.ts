import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type PhoneVerificationMode = 'required' | 'disabled';

/**
 * Réglages de sécurité de l'authentification, lus une fois au démarrage.
 * Isolés dans un fournisseur pour pouvoir les remplacer dans les tests.
 */
@Injectable()
export class AuthConfig {
  private readonly logger = new Logger(AuthConfig.name);

  /**
   * required : un compte n'est utilisable qu'après saisie du code reçu par
   * SMS ou WhatsApp. disabled : le compte est utilisable tout de suite mais
   * reste marqué « numéro non vérifié ». À passer à required dès qu'un
   * prestataire d'envoi réel est configuré.
   */
  readonly phoneVerification: PhoneVerificationMode;

  readonly otpTtlMinutes = 10;
  readonly otpMaxAttempts = 5;
  readonly otpResendCooldownSeconds = 60;

  /** Paliers de blocage après 3, 6 puis 9 échecs de PIN consécutifs. */
  readonly pinLockSteps = [
    { failures: 3, minutes: 15 },
    { failures: 6, minutes: 60 },
    { failures: 9, minutes: 24 * 60 },
  ];

  constructor(config: ConfigService) {
    const mode = config.get<string>('PHONE_VERIFICATION', 'disabled');
    this.phoneVerification = mode === 'required' ? 'required' : 'disabled';
    if (
      this.phoneVerification === 'disabled' &&
      config.get<string>('NODE_ENV') === 'production'
    ) {
      this.logger.warn(
        "PHONE_VERIFICATION=disabled en production : les numéros ne sont pas vérifiés à l'inscription.",
      );
    }
  }
}
