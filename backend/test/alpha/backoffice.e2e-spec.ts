import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { StaffRole } from '../../src/common/entities/staff-user.entity';
import { createStaffAccount } from '../../src/modules/backoffice/create-staff';
import { totpCode, totpStep } from '../../src/modules/backoffice/totp';
import { joinAndAccept } from '../helpers/join';

/**
 * Back-office (ADR-0009) : comptes d'équipe à double authentification,
 * lecture masquée, déblocage et code de réinitialisation du PIN, tout
 * journalisé avec un motif. Les jetons d'équipe et de membres ne se mélangent pas.
 */
describe('Back-office (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const PIN = '582014';
  const member = {
    phone: '+33622000001',
    name: 'Jean Kabongo Mbuyi',
    token: '',
    id: '',
  };
  const other = {
    phone: '+33622000002',
    name: 'Marie Ilunga',
    token: '',
    id: '',
  };
  const staffEmails = [
    'support.e2e@likelemba.test',
    'admin.e2e@likelemba.test',
  ];
  // Mots de passe de test uniquement, jamais utilisés ailleurs.
  const PASSWORDS = ['support-e2e-mot-de-passe', 'admin-e2e-mot-de-passe'];
  let support: {
    email: string;
    password: string;
    secret: string;
    token: string;
  };
  let admin: { email: string; password: string; secret: string; token: string };
  let tontineId: string;

  const api = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const login = (
    who: { email: string; password: string; secret: string },
    code?: string,
  ) =>
    api()
      .post('/backoffice/api/login')
      .send({
        email: who.email,
        password: who.password,
        code: code ?? totpCode(who.secret, totpStep()),
      });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);

    await db.query(`DELETE FROM "users" WHERE "phone_number" = ANY($1)`, [
      [member.phone, other.phone],
    ]);
    await db.query(`DELETE FROM "staff_users" WHERE "email" = ANY($1)`, [
      staffEmails,
    ]);
    for (const person of [member, other]) {
      const res = await api()
        .post('/auth/register')
        .send({ phone_number: person.phone, full_name: person.name, pin: PIN })
        .expect(201);
      person.token = res.body.access_token;
      person.id = res.body.user.id;
    }
    const s = await createStaffAccount(db, {
      email: staffEmails[0],
      fullName: 'Support E2E',
      role: StaffRole.SUPPORT,
      password: PASSWORDS[0],
    });
    const a = await createStaffAccount(db, {
      email: staffEmails[1],
      fullName: 'Admin E2E',
      role: StaffRole.ADMIN,
      password: PASSWORDS[1],
    });
    support = { ...s, password: PASSWORDS[0], token: '' };
    admin = { ...a, password: PASSWORDS[1], token: '' };

    const tontine = await api()
      .post('/tontines')
      .set(bearer(member.token))
      .send({
        name: 'Famille back-office',
        amount_per_member: 20,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    await joinAndAccept(
      app.getHttpServer(),
      bearer(other.token),
      bearer(member.token),
      tontine.body.invite_code,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('connexion : mot de passe et code obligatoires, code non rejouable', async () => {
    await login({ ...support, password: 'mauvais' }).expect(401);
    await login(support, '000000').expect(401);
    const code = totpCode(support.secret, totpStep());
    const ok = await login(support, code).expect(200);
    expect(ok.body.staff).toMatchObject({
      email: support.email,
      role: 'SUPPORT',
    });
    support.token = ok.body.access_token;
    await login(support, code).expect(401);
    admin.token = (await login(admin).expect(200)).body.access_token;
  });

  it('jetons séparés : un membre n’entre pas, l’équipe n’accède pas à l’app', async () => {
    await api().get('/backoffice/api/stats').expect(401);
    await api()
      .get('/backoffice/api/stats')
      .set(bearer(member.token))
      .expect(401);
    await api().get('/users/me').set(bearer(support.token)).expect(401);
  });

  it('indicateurs et recherche d’un compte, numéro masqué', async () => {
    const stats = await api()
      .get('/backoffice/api/stats')
      .set(bearer(support.token))
      .expect(200);
    expect(stats.body.users.active).toBeGreaterThanOrEqual(2);
    expect(stats.body.tontines.pending).toBeGreaterThanOrEqual(1);

    const found = await api()
      .get('/backoffice/api/users')
      .query({ phone: member.phone })
      .set(bearer(support.token))
      .expect(200);
    expect(found.body).toHaveLength(1);
    expect(found.body[0]).toMatchObject({
      id: member.id,
      full_name: member.name,
      tontines: 1,
    });
    expect(found.body[0].phone).not.toContain('22000001');
    expect(JSON.stringify(found.body)).not.toContain(member.phone);

    const detail = await api()
      .get(`/backoffice/api/users/${member.id}`)
      .set(bearer(support.token))
      .expect(200);
    expect(detail.body.tontines[0]).toMatchObject({
      id: tontineId,
      role: 'ADMIN',
    });
  });

  it('déblocage d’un compte après des échecs de PIN, avec motif', async () => {
    for (let i = 0; i < 3; i++) {
      await api()
        .post('/auth/login')
        .send({ phone_number: member.phone, pin: '000000' })
        .expect(401);
    }
    const locked = await api()
      .get(`/backoffice/api/users/${member.id}`)
      .set(bearer(support.token))
      .expect(200);
    expect(locked.body.locked_until).not.toBeNull();

    await api()
      .post(`/backoffice/api/users/${member.id}/unlock`)
      .set(bearer(support.token))
      .send({})
      .expect(400);
    const res = await api()
      .post(`/backoffice/api/users/${member.id}/unlock`)
      .set(bearer(support.token))
      .send({ reason: 'Bloqué après des erreurs, demande WhatsApp' })
      .expect(200);
    expect(res.body.locked_until).toBeNull();
    await api()
      .post('/auth/login')
      .send({ phone_number: member.phone, pin: PIN })
      .expect(200);
  });

  it('code de réinitialisation : demande vérifiée, puis nouveau PIN dans l’app', async () => {
    const refused = await api()
      .post(`/backoffice/api/users/${member.id}/reset-code`)
      .set(bearer(support.token))
      .send({ reason: 'PIN oublié', verified_from_account_number: false })
      .expect(400);
    expect(JSON.stringify(refused.body.message)).toContain('numéro du compte');

    const issued = await api()
      .post(`/backoffice/api/users/${member.id}/reset-code`)
      .set(bearer(support.token))
      .send({
        reason: 'PIN oublié, message WhatsApp reçu du numéro',
        verified_from_account_number: true,
      })
      .expect(200);
    expect(issued.body.code).toMatch(/^\d{6}$/);

    await api()
      .post('/auth/reset-pin')
      .send({
        phone_number: member.phone,
        otp: issued.body.code,
        new_pin: '730581',
      })
      .expect(200);
    await api()
      .post('/auth/login')
      .send({ phone_number: member.phone, pin: '730581' })
      .expect(200);
    // L'ancienne session de l'app est fermée par le changement de PIN.
    await api().get('/users/me').set(bearer(member.token)).expect(401);
    // Le code ne sert qu'une fois.
    await api()
      .post('/auth/reset-pin')
      .send({
        phone_number: member.phone,
        otp: issued.body.code,
        new_pin: '730582',
      })
      .expect(401);
  });

  it('vue d’une tontine en lecture seule, numéros masqués', async () => {
    const search = await api()
      .get('/backoffice/api/tontines')
      .query({ q: 'back-office' })
      .set(bearer(support.token))
      .expect(200);
    expect(search.body.map((t: { id: string }) => t.id)).toContain(tontineId);
    const detail = await api()
      .get(`/backoffice/api/tontines/${tontineId}`)
      .set(bearer(support.token))
      .expect(200);
    expect(detail.body.members).toHaveLength(2);
    expect(
      detail.body.members.every((m: { phone: string }) =>
        m.phone.includes('*'),
      ),
    ).toBe(true);
    expect(JSON.stringify(detail.body)).not.toContain(other.phone);
  });

  it('journal : réservé à l’administrateur, chaque action avec son motif, jamais le code', async () => {
    await api()
      .get('/backoffice/api/audit')
      .set(bearer(support.token))
      .expect(403);
    const log = (
      await api()
        .get('/backoffice/api/audit')
        .set(bearer(admin.token))
        .expect(200)
    ).body as {
      action: string;
      reason: string | null;
      target_id: string | null;
      metadata: unknown;
    }[];
    const actions = log.map((l) => l.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'LOGIN',
        'LOGIN_FAILED',
        'USER_SEARCH',
        'USER_UNLOCK',
        'PIN_RESET_CODE',
        'TONTINE_VIEW',
      ]),
    );
    const reset = log.find((l) => l.action === 'PIN_RESET_CODE');
    expect(reset).toMatchObject({
      target_id: member.id,
      reason: 'PIN oublié, message WhatsApp reçu du numéro',
    });
    expect(JSON.stringify(reset?.metadata)).not.toMatch(/"code"/);
  });

  it('blocage du compte d’équipe après 5 échecs', async () => {
    // Quatre échecs déjà comptés : le cinquième bloque le compte.
    await db.query(
      `UPDATE "staff_users" SET "failed_attempts" = 4 WHERE "email" = $1`,
      [support.email],
    );
    await login(support, '111111').expect(401);
    const res = await login(support).expect(401);
    expect(res.body.message).toContain('bloqué');
  });
});
