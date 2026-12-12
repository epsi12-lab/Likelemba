import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { StaffRole, StaffUser } from '../../common/entities/staff-user.entity';
import { BackofficeKeys, encryptSecret } from './secret-box';
import { generateTotpSecret, otpauthUri } from './totp';

export interface CreatedStaff {
  id: string;
  email: string;
  secret: string;
  otpauth: string;
}

/** Longueur minimale du mot de passe d'un compte d'équipe. */
export const STAFF_PASSWORD_MIN_LENGTH = 12;

/**
 * Crée un compte d'équipe. Seule voie de création (pas d'inscription en
 * ligne) : utilisée par `npm run staff:create` et par les tests. Le mot de
 * passe est choisi par la personne ; seul le secret de double
 * authentification est renvoyé, pour être enregistré une fois.
 */
export async function createStaffAccount(
  dataSource: DataSource,
  input: {
    email: string;
    fullName: string;
    role: StaffRole;
    password: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<CreatedStaff> {
  const keys = new BackofficeKeys(env);
  if (!keys.encryptionKey) {
    throw new Error(
      'BACKOFFICE_ENCRYPTION_KEY absente : utilisez la même clé que le serveur.',
    );
  }
  if (input.password.length < STAFF_PASSWORD_MIN_LENGTH) {
    throw new Error(
      `Mot de passe trop court : ${STAFF_PASSWORD_MIN_LENGTH} caractères au moins.`,
    );
  }
  const email = input.email.trim().toLowerCase();
  const secret = generateTotpSecret();
  const repo = dataSource.getRepository(StaffUser);
  const created = await repo.save(
    repo.create({
      email,
      full_name: input.fullName.trim(),
      role: input.role,
      password_hash: await bcrypt.hash(input.password, 12),
      totp_secret_encrypted: encryptSecret(keys.encryptionKey, secret),
    }),
  );
  return {
    id: created.id,
    email,
    secret,
    otpauth: otpauthUri(secret, email),
  };
}
