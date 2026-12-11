import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as supertest from 'supertest';
import { configureApp } from '../../src/app.setup';
import { joinAndAccept } from '../helpers/join';
import { AppModule } from '../../src/app.module';

const request = (supertest as any).default || supertest;

describe('Likelemba Alpha Simulation (e2e)', () => {
  let app: INestApplication;
  const tokens: string[] = [];
  const userIds: string[] = [];
  let tontineId: string;
  let inviteCode: string;
  let cycleId: string;

  const users = [
    { phone_number: '243810000001', full_name: 'User One', pin: '482915' },
    { phone_number: '243810000002', full_name: 'User Two', pin: '482915' },
    { phone_number: '243810000003', full_name: 'User Three', pin: '482915' },
    { phone_number: '243810000004', full_name: 'User Four', pin: '482915' },
    { phone_number: '243810000005', full_name: 'User Five', pin: '482915' },
    { phone_number: '243810000006', full_name: 'User Six', pin: '482915' },
  ];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    // Repart d'une base propre à chaque exécution : évite que des données
    // laissées par un run précédent (PIN changé par le test 13, cycles PAID,
    // etc.) ne fassent échouer cette exécution de façon non déterministe.
    const dataSource = app.get(DataSource);
    await dataSource.query(
      'TRUNCATE TABLE transactions, cycles, memberships, tontines, users RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Enregistrement/Connexion des 6 utilisateurs', async () => {
    for (const user of users) {
      // Tenter l'enregistrement
      let response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          phone_number: user.phone_number,
          full_name: user.full_name,
          pin: user.pin,
        });

      // Si conflit, faire le login
      if (response.status === 409) {
        response = await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            phone_number: user.phone_number,
            pin: user.pin,
          })
          .expect(200); // NestJS default for POST is 201, but many use 200 for login
      } else {
        expect(response.status).toBe(201);
      }

      expect(response.body.access_token).toBeDefined();
      tokens.push(response.body.access_token);
      userIds.push(response.body.user.id);
    }
  });

  it("2. Création d'une tontine par l'Admin (User One)", async () => {
    const response = await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        name: 'Tontine Familiale Alpha',
        amount_per_member: 100,
        currency: 'USD',
        frequency: 'WEEKLY',
        timezone: 'Europe/Paris',
        selection_method: 'FIXED',
      })
      .expect(201);

    tontineId = response.body.id;
    inviteCode = response.body.invite_code;
    expect(tontineId).toBeDefined();
    expect(inviteCode).toBeDefined();
    expect(response.body.currency).toBe('USD');
  });

  it("2b. Création d'une tontine en CDF par l'Admin", async () => {
    const response = await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        name: 'Tontine CDF Alpha',
        amount_per_member: 25000,
        currency: 'CDF',
        frequency: 'MONTHLY',
        timezone: 'Africa/Kinshasa',
        selection_method: 'FIXED',
      })
      .expect(201);

    expect(response.body.currency).toBe('CDF');
  });

  it("3. Les autres membres rejoignent la tontine via le code d'invitation", async () => {
    for (let i = 1; i < tokens.length; i++) {
      await joinAndAccept(
        app.getHttpServer(),
        { Authorization: `Bearer ${tokens[i]}` },
        { Authorization: `Bearer ${tokens[0]}` },
        inviteCode,
      );
    }
  });

  it('3b. La liste des tontines est paginée et expose le vrai nombre de membres', async () => {
    const response = await request(app.getHttpServer())
      .get('/tontines')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);

    expect(response.body.total).toBeGreaterThanOrEqual(2); // au moins la tontine USD + la CDF
    expect(response.body.page).toBe(1);

    const tontine = (
      response.body.data as Array<{ id: string; member_count: number }>
    ).find((t) => t.id === tontineId);
    expect(tontine?.member_count).toBe(6);
  });

  it('3c. Filtrage par statut et recherche par nom', async () => {
    const byStatus = await request(app.getHttpServer())
      .get('/tontines')
      .query({ status: 'PENDING' })
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);
    expect(
      (byStatus.body.data as Array<{ status: string }>).every(
        (t) => t.status === 'PENDING',
      ),
    ).toBe(true);

    const bySearch = await request(app.getHttpServer())
      .get('/tontines')
      .query({ search: 'CDF' })
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);
    expect(
      (bySearch.body.data as Array<{ name: string }>).every((t) =>
        t.name.includes('CDF'),
      ),
    ).toBe(true);
  });

  it('4. Lancement de la tontine et création du premier cycle', async () => {
    const response = await request(app.getHttpServer())
      .post(`/tontines/${tontineId}/start`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(201);

    cycleId = response.body.id; // ID du cycle créé
    expect(cycleId).toBeDefined();
  });

  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const declarationIds: string[] = [];

  it('5. Chaque membre déclare son versement (le bénéficiaire ne cotise pas)', async () => {
    // User Two (index 1) est le bénéficiaire du premier tour (cf. test 6a) :
    // seuls les 5 autres membres déclarent.
    for (let i = 0; i < tokens.length; i++) {
      if (i === 1) continue;
      const response = await request(app.getHttpServer())
        .post(`/cycles/${cycleId}/declarations`)
        .set('Authorization', `Bearer ${tokens[i]}`)
        .send({ method: 'MOBILE_MONEY', paid_on: today() })
        .expect(201);
      expect(response.body.status).toBe('DECLARED');
      expect(response.body.amount).toBe('100.00');
      declarationIds[i] = response.body.id;
    }
  });

  it("5b. L'ancien module de paiement est désactivé par défaut", async () => {
    await request(app.getHttpServer())
      .post('/payments/contribute')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ cycleId })
      .expect(404);
    await request(app.getHttpServer())
      .get('/payments/estimate-fees')
      .query({ amount: 500, type: 'PAYOUT', memberCount: 6 })
      .expect(404);
  });

  it("6. Validation par l'admin, réception par le bénéficiaire, clôture sans commission", async () => {
    // Un membre ordinaire ne valide pas
    await request(app.getHttpServer())
      .post(`/declarations/${declarationIds[3]}/validate`)
      .set('Authorization', `Bearer ${tokens[2]}`)
      .expect(403);

    for (let i = 2; i < tokens.length; i++) {
      await request(app.getHttpServer())
        .post(`/declarations/${declarationIds[i]}/validate`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .expect(200);
    }

    // Le versement de l'admin est validé par le bénéficiaire, pas par lui-même
    await request(app.getHttpServer())
      .post(`/declarations/${declarationIds[0]}/validate`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/declarations/${declarationIds[0]}/validate`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .expect(200);

    const board = await request(app.getHttpServer())
      .get(`/cycles/${cycleId}/board`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .expect(200);
    expect(board.body.pot).toBe('500.00'); // 5 × 100, aucune commission
    expect(board.body.summary.validated).toBe(5);
    expect(board.body.me.can_confirm_receipt).toBe(true);

    await request(app.getHttpServer())
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .expect(200);

    // Seul l'admin clôt le tour
    await request(app.getHttpServer())
      .post(`/cycles/${cycleId}/close`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .expect(403);
    const closed = await request(app.getHttpServer())
      .post(`/cycles/${cycleId}/close`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);
    expect(closed.body.next_cycle).not.toBeNull();
  });

  it("6a. Le cycle suivant est créé automatiquement pour le prochain non-admin dans l'ordre (admin en dernier)", async () => {
    const response = await request(app.getHttpServer())
      .get(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);

    const cycles = response.body.cycles as Array<{
      id: string;
      status: string;
      beneficiary_id: string;
    }>;
    const paidCycle = cycles.find((c) => c.id === cycleId);
    const nextCycle = cycles.find((c) => c.id !== cycleId);

    expect(paidCycle?.status).toBe('PAID');
    expect(nextCycle).toBeDefined();
    expect(nextCycle?.status).toBe('ACTIVE');
    expect(nextCycle?.beneficiary_id).toBe(userIds[2]); // User Three, position 3 (Two vient d'être servi, One/admin passe en dernier)
  });

  it('6b. Un tour clôturé ne peut pas être clôturé une seconde fois', async () => {
    await request(app.getHttpServer())
      .post(`/cycles/${cycleId}/close`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(400);
  });

  it("9. Un utilisateur externe ne peut pas consulter une tontine dont il n'est pas membre", async () => {
    const outsider = {
      phone_number: '243899999999',
      full_name: 'Outsider',
      pin: '482915',
    };
    let response = await request(app.getHttpServer())
      .post('/auth/register')
      .send(outsider);
    if (response.status === 409) {
      response = await request(app.getHttpServer()).post('/auth/login').send({
        phone_number: outsider.phone_number,
        pin: outsider.pin,
      });
    }
    const outsiderToken: string = response.body.access_token;

    await request(app.getHttpServer())
      .get(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/tontines/${tontineId}/start`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);
  });

  it('10. Une tontine avec des versements validés ne peut plus être supprimée (historique immuable)', async () => {
    await request(app.getHttpServer())
      .delete(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(400);
  });

  it('11. Le montant/la devise ne peuvent plus être modifiés une fois la tontine démarrée', async () => {
    await request(app.getHttpServer())
      .patch(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ amount_per_member: 999 })
      .expect(400);

    // Le nom reste modifiable
    const response = await request(app.getHttpServer())
      .patch(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ name: 'Tontine Familiale Alpha (renommée)' })
      .expect(200);

    expect(response.body.name).toBe('Tontine Familiale Alpha (renommée)');
    expect(parseFloat(response.body.amount_per_member)).toBe(100);
  });

  it('12. Un champ hors liste blanche (ex: creator_id) est refusé, pas de mass assignment', async () => {
    // La validation globale (forbidNonWhitelisted) rejette toute propriété
    // inconnue du DTO, comme en production.
    await request(app.getHttpServer())
      .patch(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ name: 'Sans changement de propriétaire', creator_id: userIds[1] })
      .expect(400);

    const response = await request(app.getHttpServer())
      .get(`/tontines/${tontineId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(200);
    expect(response.body.creator_id).toBe(userIds[0]);
  });

  it("13. Réinitialisation du PIN : un code bidon ('123456' ou autre) est rejeté, seul le vrai OTP fonctionne", async () => {
    const victim = users[0]; // User One

    // Un attaquant qui ne connaît que le numéro ne peut plus utiliser l'ancien
    // code magique '123456' : il doit avoir demandé un vrai OTP au préalable.
    await request(app.getHttpServer())
      .post('/auth/reset-pin')
      .send({
        phone_number: victim.phone_number,
        otp: '123456',
        new_pin: '907153',
      })
      .expect(401);

    const requestResponse = await request(app.getHttpServer())
      .post('/auth/request-reset-pin')
      .send({ phone_number: victim.phone_number })
      .expect(200);

    const realOtp = requestResponse.body.debug_otp;
    expect(realOtp).toBeDefined();

    // Un mauvais code, même après une vraie demande, est rejeté
    await request(app.getHttpServer())
      .post('/auth/reset-pin')
      .send({
        phone_number: victim.phone_number,
        otp: '000000',
        new_pin: '590284',
      })
      .expect(401);

    // Le vrai code fonctionne et permet de se reconnecter avec le nouveau PIN
    await request(app.getHttpServer())
      .post('/auth/reset-pin')
      .send({
        phone_number: victim.phone_number,
        otp: realOtp,
        new_pin: '590284',
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone_number: victim.phone_number, pin: '590284' })
      .expect(200);

    // Le code est à usage unique : le rejouer échoue désormais
    await request(app.getHttpServer())
      .post('/auth/reset-pin')
      .send({
        phone_number: victim.phone_number,
        otp: realOtp,
        new_pin: '736104',
      })
      .expect(401);
  });

  it('14. La demande de réinitialisation ne révèle pas si le numéro existe (anti-énumération)', async () => {
    const knownResponse = await request(app.getHttpServer())
      .post('/auth/request-reset-pin')
      .send({ phone_number: users[0].phone_number })
      .expect(200);

    const unknownResponse = await request(app.getHttpServer())
      .post('/auth/request-reset-pin')
      .send({ phone_number: '243800000000' })
      .expect(200);

    expect(knownResponse.body.message).toBe(unknownResponse.body.message);
  });

  it('15. Après une réinitialisation du PIN, les anciens jetons sont révoqués', async () => {
    // tokens[0] a été émis avant la réinitialisation du test 13
    await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .expect(401);
  });

  it('16. Les données internes de sécurité ne sont jamais renvoyées', async () => {
    const response = await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', `Bearer ${tokens[1]}`)
      .expect(200);
    for (const field of [
      'pin_hash',
      'pin_attempts',
      'lock_until',
      'otp_hash',
      'otp_attempts',
      'token_version',
    ]) {
      expect(response.body).not.toHaveProperty(field);
    }
  });

  it('17. Un PIN à 4 chiffres est refusé pour un nouveau compte', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        phone_number: '243810000077',
        full_name: 'Nouveau Compte',
        pin: '4829',
      })
      .expect(400);
  });
});
