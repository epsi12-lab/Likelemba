import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { AuthConfig } from '../../src/modules/auth/auth.config';

/**
 * Parcours d'inscription quand la vérification du numéro est obligatoire
 * (PHONE_VERIFICATION=required, à activer dès qu'un prestataire SMS ou
 * WhatsApp est branché).
 */
describe('Vérification du numéro (e2e)', () => {
  let app: INestApplication<App>;
  const phone = '+243820000001';
  const pin = '582014';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthConfig)
      .useValue({
        phoneVerification: 'required',
        otpTtlMinutes: 10,
        otpMaxAttempts: 5,
        otpResendCooldownSeconds: 60,
        pinLockSteps: [
          { failures: 3, minutes: 15 },
          { failures: 6, minutes: 60 },
          { failures: 9, minutes: 1440 },
        ],
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    await app
      .get(DataSource)
      .query(`DELETE FROM "users" WHERE "phone_number" = $1`, [phone]);
  });

  afterAll(async () => {
    await app.close();
  });

  let otp: string;

  it("l'inscription envoie un code et ne donne pas de jeton", async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ phone_number: phone, full_name: 'Test Vérif', pin })
      .expect(201);
    expect(response.body.verification_required).toBe(true);
    expect(response.body.access_token).toBeUndefined();
    otp = response.body.debug_otp;
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('la connexion est refusée tant que le numéro n’est pas vérifié', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone_number: phone, pin })
      .expect(403);
    expect(response.body.code).toBe('PHONE_NOT_VERIFIED');
  });

  it('un mauvais code est refusé', async () => {
    await request(app.getHttpServer())
      .post('/auth/verify-phone')
      .send({
        phone_number: phone,
        otp: otp === '000000' ? '000001' : '000000',
      })
      .expect(401);
  });

  it('le bon code donne un jeton et débloque la connexion', async () => {
    const verified = await request(app.getHttpServer())
      .post('/auth/verify-phone')
      .send({ phone_number: phone, otp })
      .expect(200);
    expect(verified.body.access_token).toBeDefined();
    expect(verified.body.user.phone_verified).toBe(true);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone_number: phone, pin })
      .expect(200);
    expect(login.body.must_change_pin).toBe(false);
  });

  it('un numéro vérifié ne peut plus être réinscrit', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ phone_number: phone, full_name: 'Autre', pin: '907153' })
      .expect(409);
  });
});
