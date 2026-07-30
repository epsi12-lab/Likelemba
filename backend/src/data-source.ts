import 'dotenv/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { User } from './common/entities/user.entity';
import { Tontine } from './common/entities/tontine.entity';
import { Membership } from './common/entities/membership.entity';
import { Cycle } from './common/entities/cycle.entity';
import { Transaction } from './common/entities/transaction.entity';

const entities = [User, Tontine, Membership, Cycle, Transaction];
const migrations = [__dirname + '/migrations/*.{ts,js}'];

const dbUrl = process.env.DATABASE_URL;

const options: DataSourceOptions = dbUrl
  ? {
      type: 'postgres',
      url: dbUrl,
      entities,
      migrations,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    }
  : {
      type: 'postgres',
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities,
      migrations,
    };

// Utilisé par le CLI TypeORM (migration:generate / migration:run / migration:revert)
// et par AppModule en production pour appliquer les migrations au démarrage.
export const AppDataSource = new DataSource(options);
