import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as supertest from 'supertest';
import { AppModule } from '../../src/app.module';
import { TransactionStatus } from '../../src/common/entities/transaction.entity';

// Polyfill pour Node.js 18 car NestJS 11 attend crypto globalement
if (typeof global.crypto === 'undefined' || !global.crypto.randomUUID) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const crypto = require('crypto');
  if (typeof global.crypto === 'undefined') {
    Object.defineProperty(global, 'crypto', {
      value: {
        getRandomValues: (arr: any) => crypto.randomBytes(arr.length),
        randomUUID: () => crypto.randomUUID(),
      },
      writable: true,
      configurable: true,
    });
  } else {
    (global.crypto as any).randomUUID = () => crypto.randomUUID();
  }
}

const request = (supertest as any).default || supertest;

describe('Likelemba Alpha Simulation (e2e)', () => {
  let app: INestApplication;
  let tokens: string[] = [];
  let userIds: string[] = [];
  let tontineId: string;
  let cycleId: string;

  const users = [
    { phone_number: '243810000001', full_name: 'User One', pin: '1234' },
    { phone_number: '243810000002', full_name: 'User Two', pin: '1234' },
    { phone_number: '243810000003', full_name: 'User Three', pin: '1234' },
    { phone_number: '243810000004', full_name: 'User Four', pin: '1234' },
    { phone_number: '243810000005', full_name: 'User Five', pin: '1234' },
    { phone_number: '243810000006', full_name: 'User Six', pin: '1234' },
  ];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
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

  it('2. Création d\'une tontine par l\'Admin (User One)', async () => {
    const response = await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        name: 'Tontine Familiale Alpha',
        amount_per_member: 100,
        currency: 'USD',
        frequency: 'WEEKLY',
        selection_method: 'FIXED',
      })
      .expect(201);

    tontineId = response.body.id;
    expect(tontineId).toBeDefined();
    expect(response.body.currency).toBe('USD');
  });

  it('2b. Création d\'une tontine en CDF par l\'Admin', async () => {
    const response = await request(app.getHttpServer())
      .post('/tontines')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        name: 'Tontine CDF Alpha',
        amount_per_member: 25000,
        currency: 'CDF',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
      })
      .expect(201);

    expect(response.body.currency).toBe('CDF');
  });

  it('3. Les autres membres rejoignent la tontine', async () => {
    // Note: Dans le MVP, rejoindre se fait via invite_code, 
    // ici on simplifie ou on utilise l'endpoint direct si implémenté
    // Pour cet e2e, on suppose que l'admin peut ajouter ou qu'ils rejoignent
    for (let i = 1; i < tokens.length; i++) {
      await request(app.getHttpServer())
        .post('/tontines/join')
        .set('Authorization', `Bearer ${tokens[i]}`)
        .send({ tontineId }) // Dans la réalité, on utiliserait un inviteCode
        .expect(201);
    }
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
    for (let i = 0; i < tokens.length; i++) {
      const response = await request(app.getHttpServer())
        .post('/payments/contribute')
        .set('Authorization', `Bearer ${tokens[i]}`)
        .send({
          cycleId,
          userId: userIds[i],
          amount: 100,
          phoneNumber: users[i].phone_number,
          pin: '1234',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      
      // Simuler le Webhook de succès pour chaque transaction
      await request(app.getHttpServer())
        .post('/payments/webhook')
        .send({
          provider_ref: response.body.transaction.provider_ref,
          status: 'SUCCESS',
          currency: 'USD',
        })
        .expect(200);
    }
  });

  it('6. Vérification et Versement du pot (Payout) avec commission de 2%', async () => {
    // User One est le bénéficiaire (position 1)
    const totalPot = 600; // 6 membres * 100$
    const expectedCommission = 12; // 600 * 0.02
    const expectedNet = 600 - 12 - 2; // - commission Likelemba - aggregator_fee (2$ par défaut dans le mock)

    const response = await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        cycleId,
        beneficiaryId: userIds[0],
        totalAmount: totalPot,
        phoneNumber: users[0].phone_number,
        memberCount: 6,
        pin: '1234',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(parseFloat(response.body.transaction.fee_amount)).toBe(expectedCommission);
    expect(parseFloat(response.body.transaction.amount)).toBe(expectedNet);
  });

  it('7. Simulation avec 5 membres pour vérifier le nouveau seuil de gratuité', async () => {
    // On utilise les 5 premiers utilisateurs
    const totalPot = 500; // 5 membres * 100$
    const expectedCommission = 10; // 500 * 0.02 (car 5 > 4)
    const expectedNet = 500 - 10 - 2; // - commission - aggregator_fee

    const response = await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        cycleId, // On réutilise le même cycleId pour simplifier le test technique
        beneficiaryId: userIds[0],
        totalAmount: totalPot,
        phoneNumber: users[0].phone_number,
        memberCount: 5,
        pin: '1234',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(parseFloat(response.body.transaction.fee_amount)).toBe(expectedCommission);
    expect(parseFloat(response.body.transaction.amount)).toBe(expectedNet);
  });

  it('8. Simulation avec 4 membres (doit être gratuit)', async () => {
    const totalPot = 400; // 4 membres * 100$
    const expectedCommission = 0; // Gratuit car 4 <= 4
    const expectedNet = 400 - 0 - 2; // - 0 commission - aggregator_fee

    const response = await request(app.getHttpServer())
      .post('/payments/payout')
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({
        cycleId,
        beneficiaryId: userIds[0],
        totalAmount: totalPot,
        phoneNumber: users[0].phone_number,
        memberCount: 4,
        pin: '1234',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(parseFloat(response.body.transaction.fee_amount)).toBe(expectedCommission);
    expect(parseFloat(response.body.transaction.amount)).toBe(expectedNet);
  });
});
