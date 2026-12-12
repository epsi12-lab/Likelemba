import { randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { StaffRole, StaffUser } from '../../common/entities/staff-user.entity';
import { BackofficeKeys, encryptSecret } from './secret-box';
import { generateTotpSecret, otpauthUri } from './totp';

export interface CreatedStaff {
  id: string;
  email: string;
  password: string;
  secret: string;
  otpauth: string;
}

/**
 * Crée un compte d'équipe. Seule voie de création (pas d'inscription en
 * ligne) : utilisée par `npm run staff:create` et par les tests. Le mot de
 * passe et le secret de double authentification ne sont affichés qu'une fois.
 */
export async function createStaffAccount(
  dataSource: DataSource,
  input: { email: string; fullName: string; role: StaffRole },
  env: NodeJS.ProcessEnv = process.env,
): Promise<CreatedStaff> {
  const keys = new BackofficeKeys(env);
  if (!keys.encryptionKey) {
    throw new Error(
      'BACKOFFICE_ENCRYPTION_KEY absente : utilisez la même clé que le serveur.',
    );
  }
  const email = input.email.trim().toLowerCase();
  const password = randomBytes(18).toString('base64url');
  const secret = generateTotpSecret();
  const repo = dataSource.getRepository(StaffUser);
  const created = await repo.save(
    repo.create({
      email,
      full_name: input.fullName.trim(),
      role: input.role,
      password_hash: await bcrypt.hash(password, 12),
      totp_secret_encrypted: encryptSecret(keys.encryptionKey, secret),
    }),
  );
  return {
    id: created.id,
    email,
    password,
    secret,
    otpauth: otpauthUri(secret, email),
  };
}
