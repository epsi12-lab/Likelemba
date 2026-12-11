import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { joinAndAccept } from '../helpers/join';
import { AppModule } from '../../src/app.module';

/** Étape 3a : devises, montants, numéros internationaux, fuseau, délai de grâce. */
describe('Fondations internationales (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let tontineId: string;
  let inviteCode: string;
  let memberToken: string;

  const admin = { phone: '+33 6 12 34 56 78', e164: '+33612345678' };
  const member = { phone: '0032470123456', e164: '+32470123456' };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    await app
      .get(DataSource)
      .query(`DELETE FROM "users" WHERE "phone_number" = ANY($1)`, [
        [admin.e164, member.e164],
      ]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('normalise un numéro français au format international', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        phone_number: admin.phone,
        full_name: 'Admin Paris',
        pin: '582014',
      })
      .expect(201);
    expect(response.body.user.phone_number).toBe(admin.e164);
    token = response.body.access_token;
  });

  it('accepte la connexion avec une autre écriture du même numéro', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone_number: '0033612345678', pin: '582014' })
      .expect(200);
  });

  it('refuse un numéro d’un pays non pris en charge', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        phone_number: '+1 415 555 2671',
        full_name: 'Hors zone',
        pin: '582014',
      })
      .expect(400);
  });

  it('crée une tontine en euros avec délai de grâce par défaut', async () => {
    const response = await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Famille Strasbourg',
        amount_per_member: 50.25,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    expect(response.body.currency).toBe('EUR');
    expect(response.body.amount_per_member).toBe('50.25');
    expect(response.body.contribution_minor).toBe(5025);
    expect(response.body.grace_days).toBe(3);
    expect(response.body.timezone).toBe('Europe/Paris');
    tontineId = response.body.id;
    inviteCode = response.body.invite_code;
  });

  it.each([
    ['un montant à 3 décimales', { amount_per_member: 10.555 }],
    ['un délai de grâce de 4 jours', { grace_days: 4 }],
    ['un fuseau inconnu', { timezone: 'Mars/Olympus' }],
    ['l’absence de fuseau', { timezone: undefined }],
  ])('refuse %s', async (_label, override) => {
    await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Invalide',
        amount_per_member: 10,
        currency: 'EUR',
        frequency: 'WEEKLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
        ...override,
      })
      .expect(400);
  });

  it('calcule l’échéance du premier tour à 18 h heure de Paris', async () => {
    const memberResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        phone_number: member.phone,
        full_name: 'Membre Bruxelles',
        pin: '907153',
      })
      .expect(201);
    memberToken = memberResponse.body.access_token;
    await joinAndAccept(
      app.getHttpServer(),
      { Authorization: `Bearer ${memberToken}` },
      { Authorization: `Bearer ${token}` },
      inviteCode,
    );

    const cycle = await request(app.getHttpServer())
      .post(`/tontines/${tontineId}/start`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    const dueAt = new Date(cycle.body.due_at);
    const hourInParis = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(dueAt);
    expect(hourInParis).toBe('18');
    const graceMs =
      new Date(cycle.body.grace_until).getTime() - dueAt.getTime();
    // 3 jours, à une heure près en cas de changement d'heure
    expect(Math.abs(graceMs - 3 * 86_400_000)).toBeLessThanOrEqual(3_600_000);
  });

  it('fige fuseau et délai de grâce une fois la tontine démarrée', async () => {
    await request(app.getHttpServer())
      .patch(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ grace_days: 1 })
      .expect(400);
  });
});
