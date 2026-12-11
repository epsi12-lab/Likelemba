import { Logger } from '@nestjs/common';
import { App, cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export const PUSH_SENDER = Symbol('PUSH_SENDER');

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

/**
 * Les « jetons » enregistrés sont des identifiants d'installation Firebase
 * (FID), que l'app reçoit par onRegistered depuis firebase_messaging 17.
 */
export interface PushSender {
  /** Envoie à des appareils ; renvoie ceux que FCM déclare invalides. */
  send(tokens: string[], message: PushMessage): Promise<string[]>;
}

/** Aucun envoi réel : développement, tests, ou Firebase pas encore configuré. */
export class LogPushSender implements PushSender {
  private readonly logger = new Logger('Push');
  readonly sent: { tokens: string[]; message: PushMessage }[] = [];

  send(tokens: string[], message: PushMessage) {
    this.sent.push({ tokens, message });
    // Ni jeton ni contenu dans les journaux : seulement le volume.
    this.logger.debug(`Push simulé vers ${tokens.length} appareil(s)`);
    return Promise.resolve([]);
  }
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/**
 * Firebase Cloud Messaging, avec le compte de service du projet Firebase
 * (FIREBASE_SERVICE_ACCOUNT : le fichier JSON encodé en base64).
 */
export class FcmPushSender implements PushSender {
  private readonly logger = new Logger('Push');
  private readonly app: App;

  constructor(serviceAccountBase64: string) {
    const json = JSON.parse(
      Buffer.from(serviceAccountBase64, 'base64').toString('utf8'),
    ) as { project_id: string; client_email: string; private_key: string };
    this.app = initializeApp(
      {
        credential: cert({
          projectId: json.project_id,
          clientEmail: json.client_email,
          privateKey: json.private_key,
        }),
      },
      'likelemba-push',
    );
  }

  async send(tokens: string[], message: PushMessage): Promise<string[]> {
    if (tokens.length === 0) return [];
    const result = await getMessaging(this.app).sendEachForMulticast({
      fids: tokens,
      notification: { title: message.title, body: message.body },
      data: message.data,
      android: { priority: 'high' },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    const invalid: string[] = [];
    result.responses.forEach((r, i) => {
      if (!r.success && r.error && INVALID_TOKEN_CODES.has(r.error.code)) {
        invalid.push(tokens[i]);
      }
    });
    if (result.failureCount > invalid.length) {
      this.logger.warn(
        `${result.failureCount - invalid.length} envoi(s) push en échec`,
      );
    }
    return invalid;
  }

  async onModuleDestroy() {
    await deleteApp(this.app);
  }
}
