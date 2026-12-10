import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDatabaseOptions } from './config/database.config';

// Utilisé par le CLI TypeORM (migration:generate / migration:run / migration:revert).
// Même configuration que l'application (voir config/database.config.ts).
export const AppDataSource = new DataSource({
  ...buildDatabaseOptions(process.env),
  synchronize: false,
  migrationsRun: false,
});
