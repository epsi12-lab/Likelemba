import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from 'crypto';

/**
 * Clés du back-office. En production, `BACKOFFICE_ENCRYPTION_KEY` (32 octets
 * en base64) est obligatoire : sans elle, le back-office refuse de servir.
 * Hors production, une clé est dérivée de `JWT_SECRET` pour les tests.
 */
export class BackofficeKeys {
  readonly encryptionKey: Buffer | null;
  readonly jwtSecret: string | null;

  constructor(env: NodeJS.ProcessEnv) {
    const raw = env.BACKOFFICE_ENCRYPTION_KEY;
    let key: Buffer | null = null;
    if (raw) {
      key = Buffer.from(raw, 'base64');
      if (key.length !== 32) {
        throw new Error(
          'BACKOFFICE_ENCRYPTION_KEY doit faire 32 octets encodés en base64',
        );
      }
    } else if (env.NODE_ENV !== 'production' && env.JWT_SECRET) {
      key = createHash('sha256')
        .update(`backoffice:${env.JWT_SECRET}`)
        .digest();
    }
    this.encryptionKey = key;
    // Secret de signature distinct de celui des membres : un jeton d'équipe
    // n'est jamais accepté par l'app, et inversement.
    this.jwtSecret = key
      ? createHmac('sha256', key).update('backoffice-jwt').digest('base64')
      : null;
  }

  get configured(): boolean {
    return this.encryptionKey !== null;
  }
}

/** Longueur de l'étiquette d'authentification AES-GCM, en octets. */
const GCM_TAG_LENGTH = 16;

export function encryptSecret(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: GCM_TAG_LENGTH,
  });
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv, tag, data]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64')))
    .join(':');
}

export function decryptSecret(key: Buffer, payload: string): string {
  const [version, iv, tag, data] = payload.split(':');
  if (version !== 'v1' || !iv || !tag || !data) {
    throw new Error('Secret chiffré illisible');
  }
  const tagBytes = Buffer.from(tag, 'base64');
  // Une étiquette tronquée affaiblit l'authentification GCM : on exige les
  // 16 octets complets, et Node la vérifie aussi via authTagLength.
  if (tagBytes.length !== GCM_TAG_LENGTH) {
    throw new Error('Secret chiffré illisible');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(iv, 'base64'),
    { authTagLength: GCM_TAG_LENGTH },
  );
  decipher.setAuthTag(tagBytes);
  return Buffer.concat([
    decipher.update(Buffer.from(data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
