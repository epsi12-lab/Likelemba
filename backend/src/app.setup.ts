import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { StorageUnavailableFilter } from './modules/storage/storage-unavailable.filter';

/**
 * Réglages communs à l'application réelle et aux tests de bout en bout, pour
 * que les tests vérifient exactement le comportement de production
 * (validation des entrées, en-têtes de sécurité).
 */
export function configureApp(app: INestApplication): void {
  app.use(helmet());

  // L'authentification se fait par Bearer token (pas de cookie de session),
  // donc aucun risque à refléter l'origine de la requête : nécessaire pour
  // que le portail web (Flutter Web) puisse appeler le backend.
  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new StorageUnavailableFilter());
}
