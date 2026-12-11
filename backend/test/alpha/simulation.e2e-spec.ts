import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as supertest from 'supertest';
import { configureApp } from '../../src/app.setup';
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
      await request(app.getHttpServer())
        .post('/tontines/join')
        .set('Authorization', `Bearer ${tokens[i]}`)
        .send({ inviteCode })
        .expect(201);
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

  it('5. Simulation des cotisations (Contributions)', async () => {
    // User Two (index 1) est le bénéficiaire du premier cycle (cf. test 6) :
    // il ne cotise jamais pour son propre tour, seuls les 5 autres membres
    // paient.
    for (let i = 0; i < tokens.length; i++) {
      if (i === 1) continue;
      const response = await request(app.getHttpServer())
        .post('/payments/contribute')
        .set('Authorization', `Bearer ${tokens[i]}`)
        .send({
          cycleId,
          amount: 100,
          phoneNumber: users[i].phone_number,
          pin: '482915',
        })
        .expect(201);

      expect(response.body.success).toBe(true);

      // Simuler le Webhook de succès pour chaque transaction
      await request(app.getHttpServer())
        .post('/payments/webhook')
        .set('x-webhook-secret', process.env.PAYMENT_WEBHOOK_SECRET as string)
        .send({
          provider_ref: response.body.transaction.provider_ref,
          status: 'SUCCESS',
          currency: 'USD',
        })
        .expect(200);
    }
  });

  it('5b. Le webhook rejette un appel sans le secret partagé', async () => {
    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send({ provider_ref: 'FAKE-REF', status: 'SUCCESS', currency: 'USD' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/payments/webhook')
      .set('x-webhook-secret', 'un-mauvais-secret')
      .send({ provider_ref: 'FAKE-REF', status: 'SUCCESS', currency: 'USD' })
      .expect(401);
  });

  it('6. Vérification et Versement du pot (Payout) avec commission de 2%', async () => {
    // En ordre FIXE, l'administrateur (User One, position 1) passe toujours
    // en dernier pour la crédibilité du groupe : le premier cycle désigne
    // donc User Two (premier non-admin par position), qui ne cotise pas
    // pour son propre tour (5 cotisations de 100$ des autres membres, pas
    // 6). Le montant total, le nombre de membres et le numéro de destination
    // sont désormais recalculés côté serveur à partir de l'état réel en base
    // — le client ne fournit plus que le PIN.
    const expectedCommission = 10; // 500 * 0.02 (pot = 5 cotisations, le bénéficiaire ne paie pas)
    const expectedNet = 500 - 10 - 2; // - commission Likelemba - aggregator_fee (2$ par défaut dans le mock)

    // D'abord, un membre non-admin ne doit pas pouvoir déclencher le versement
    await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[1]}`)
      .send({ cycleId, pin: '482915' })
      .expect(403);

    const response = await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        cycleId,
        pin: '482915',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(parseFloat(response.body.transaction.fee_amount)).toBe(
      expectedCommission,
    );
    expect(parseFloat(response.body.transaction.amount)).toBe(expectedNet);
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

  it('6b. Un versement déjà effectué ne peut pas être rejoué sur le même cycle', async () => {
    await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ cycleId, pin: '482915' })
      .expect(400);
  });

  // Les scénarios 5 et 4 membres testent uniquement le barème des frais
  // (seuil de gratuité à 4 membres), indépendamment d'un vrai versement :
  // on utilise donc l'endpoint de simulation dédié plutôt que de rejouer
  // un payout avec un memberCount fictif sur un cycle déjà soldé.
  it('7. Barème des frais avec 5 membres (commission de 2% applicable)', async () => {
    const totalPot = 500; // 5 membres * 100$
    const expectedCommission = 10; // 500 * 0.02 (car 5 > 4)
    const expectedNet = 500 - 10 - 2; // - commission - aggregator_fee

    const response = await request(app.getHttpServer())
      .get('/payments/estimate-fees')
      .query({ amount: totalPot, type: 'PAYOUT', memberCount: 5 })
      .expect(200);

    expect(response.body.fees.likelemba).toBe(expectedCommission);
    expect(response.body.netAmount).toBe(expectedNet);
  });

  it('8. Barème des frais avec 4 membres (doit être gratuit)', async () => {
    const totalPot = 400; // 4 membres * 100$
    const expectedCommission = 0; // Gratuit car 4 <= 4
    const expectedNet = 400 - 0 - 2; // - 0 commission - aggregator_fee

    const response = await request(app.getHttpServer())
      .get('/payments/estimate-fees')
      .query({ amount: totalPot, type: 'PAYOUT', memberCount: 4 })
      .expect(200);

    expect(response.body.fees.likelemba).toBe(expectedCommission);
    expect(response.body.netAmount).toBe(expectedNet);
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

  it('10. Une tontine avec des transactions validées ne peut plus être supprimée (historique immuable)', async () => {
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
