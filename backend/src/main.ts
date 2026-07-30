import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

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
    .setDescription('Documentation de l\'API de gestion de tontines Likelemba')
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
bootstrap();
