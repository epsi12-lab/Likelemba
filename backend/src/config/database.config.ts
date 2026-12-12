import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { User } from '../common/entities/user.entity';
import { Tontine } from '../common/entities/tontine.entity';
import { Membership } from '../common/entities/membership.entity';
import { Cycle } from '../common/entities/cycle.entity';
import { Transaction } from '../common/entities/transaction.entity';
import { Declaration } from '../common/entities/declaration.entity';
import { DeclarationComment } from '../common/entities/declaration-comment.entity';
import { ActivityEvent } from '../common/entities/activity-event.entity';
import { DeclarationProof } from '../common/entities/declaration-proof.entity';
import { TurnSwap } from '../common/entities/turn-swap.entity';
import { JoinRequest } from '../common/entities/join-request.entity';
import { SeasonInvitation } from '../common/entities/season-invitation.entity';
import { StaffUser } from '../common/entities/staff-user.entity';
import { StaffAuditLog } from '../common/entities/staff-audit-log.entity';
import { Notification } from '../common/entities/notification.entity';
import { DeviceToken } from '../common/entities/device-token.entity';

export const ENTITIES = [
  User,
  Tontine,
  Membership,
  Cycle,
  Transaction,
  Declaration,
  DeclarationComment,
  ActivityEvent,
  DeclarationProof,
  TurnSwap,
  JoinRequest,
  SeasonInvitation,
  StaffUser,
  StaffAuditLog,
  Notification,
  DeviceToken,
];
const MIGRATIONS = [__dirname + '/../migrations/*.{ts,js}'];

type Env = Record<string, string | undefined>;

/**
 * Options TLS de la connexion Postgres.
 * - DATABASE_SSL_CA (certificat PEM de l'hébergeur, ex. Supabase) : le
 *   certificat et le nom d'hôte du serveur sont réellement vérifiés.
 * - Production, ou DATABASE_SSL=true, sans DATABASE_SSL_CA : refus de
 *   démarrer. Une connexion chiffrée sans vérification du certificat
 *   n'empêche pas une interception ; ce mode n'existe plus.
 * - Sinon : pas de TLS (base locale de développement ou de CI).
 */
export function buildSslOptions(env: Env): PostgresConnectionOptions['ssl'] {
  const ca = env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');
  if (ca) {
    return { ca, rejectUnauthorized: true };
  }
  if (env.DATABASE_SSL === 'true' || env.NODE_ENV === 'production') {
    throw new Error(
      'DATABASE_SSL_CA manquant : la connexion TLS à la base doit vérifier le ' +
        'certificat du serveur (voir docs/operations/base-de-donnees.md).',
    );
  }
  return false;
}

/**
 * Options TypeORM communes à l'application et au CLI de migration, pour
 * qu'il n'existe qu'une seule configuration de base de données.
 *
 * En production, le schéma est géré exclusivement par les migrations :
 * `synchronize` pourrait modifier ou perdre des données sur un simple
 * changement d'entité.
 */
export function buildDatabaseOptions(env: Env): PostgresConnectionOptions {
  const isProduction = env.NODE_ENV === 'production';
  const common = {
    type: 'postgres' as const,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    ssl: buildSslOptions(env),
  };

  if (env.DATABASE_URL) {
    return {
      ...common,
      url: env.DATABASE_URL,
      synchronize: !isProduction && env.DB_SYNCHRONIZE !== 'false',
      migrationsRun: isProduction,
    };
  }

  return {
    ...common,
    host: env.DB_HOST,
    port: env.DB_PORT ? Number(env.DB_PORT) : 5432,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    synchronize: !isProduction && env.DB_SYNCHRONIZE !== 'false',
    migrationsRun: isProduction,
  };
}
