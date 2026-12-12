import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../src/app.setup';
import { AppModule } from './../src/app.module';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health répond 200 avec la base disponible', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'up' });
  });
});

// Le site statique n'est branché que si l'adaptateur HTTP existe quand le
// module est compilé : Test.createTestingModule() ne le fournit pas encore,
// on crée donc l'application comme en production.
describe('Site statique (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /.well-known/security.txt publie le contact sécurité (RFC 9116)', async () => {
    const response = await request(app.getHttpServer())
      .get('/.well-known/security.txt')
      .expect(200);
    expect(response.text).toContain('Contact: mailto:');
    expect(response.text).toMatch(/^Expires: /m);
  });

  it('le site public reste servi à la racine', async () => {
    await request(app.getHttpServer()).get('/robots.txt').expect(200);
    await request(app.getHttpServer()).get('/').expect(200);
    await request(app.getHttpServer()).get('/backoffice/').expect(200);
  });
});
