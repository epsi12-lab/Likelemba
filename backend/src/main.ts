import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Derrière le proxy de l'hébergeur, Express voit sinon l'adresse du proxy
  // pour toutes les requêtes : la limitation de débit deviendrait globale au
  // lieu d'être par client (audit, constat C5). TRUST_PROXY = nombre de
  // proxys de confiance devant l'API (1 sur Render, 0 en local).
  const trustProxy = Number(process.env.TRUST_PROXY ?? 0);
  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  }

  // Ferme proprement les connexions (base, tâches planifiées) quand
  // l'hébergeur arrête ou redéploie le service.
  app.enableShutdownHooks();

  app.use(helmet());

  // L'authentification se fait par Bearer token (pas de cookie de session),
  // donc aucun risque à refléter l'origine de la requête : nécessaire pour
  // que le portail web (Flutter Web, servi depuis une origine potentiellement
  // différente de l'API en dev) puisse appeler le backend.
  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Likelemba API')
    .setDescription("Documentation de l'API de gestion de tontines Likelemba")
    .setVersion('1.0')
    .addTag('auth')
    .addTag('users')
    .addTag('tontines')
    .addTag('cycles')
    .addTag('payments')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
