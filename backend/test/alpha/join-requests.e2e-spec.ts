import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';

/**
 * Lot « adhésion » : un code d'invitation crée une demande que
 * l'administrateur accepte ou refuse ; code long ; essais limités par compte.
 */
describe("Demandes d'adhésion (e2e)", () => {
  let app: INestApplication<App>;
  const people = {
    A: { phone: '+33619000001', name: 'Admin Adhésion', token: '', id: '' },
    B: { phone: '+33619000002', name: 'Cousin Adhésion', token: '', id: '' },
    C: { phone: '+33619000003', name: 'Inconnu Adhésion', token: '', id: '' },
    D: { phone: '+33619000004', name: 'Curieux Adhésion', token: '', id: '' },
  };
  let tontineId: string;
  let code: string;
  let requestB: string;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof people) => ({
    Authorization: `Bearer ${people[who].token}`,
  });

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
        Object.values(people).map((p) => p.phone),
      ]);
    for (const person of Object.values(people)) {
      const res = await api()
        .post('/auth/register')
        .send({
          phone_number: person.phone,
          full_name: person.name,
          pin: '582014',
        })
        .expect(201);
      person.token = res.body.access_token;
      person.id = res.body.user.id;
    }

    const tontine = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: 'Famille adhésion',
        amount_per_member: 20,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    code = tontine.body.invite_code;
  });

  afterAll(async () => {
    await app.close();
  });

  it('code long, sans caractères ambigus', () => {
    expect(code).toMatch(/^LIK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  it('le code crée une demande, pas une adhésion', async () => {
    const res = await api()
      .post('/tontines/join')
      .set(as('B'))
      .send({ inviteCode: code })
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'PENDING',
      tontine_id: tontineId,
    });
    requestB = res.body.request_id;

    // Pas encore membre : la tontine reste invisible.
    const detail = await api().get(`/tontines/${tontineId}`).set(as('B'));
    expect(detail.status).not.toBe(200);
    const list = await api().get('/tontines').set(as('B')).expect(200);
    expect(list.body.data).toHaveLength(0);

    // Redemander ne crée pas de doublon.
    const again = await api()
      .post('/tontines/join')
      .set(as('B'))
      .send({ inviteCode: code })
      .expect(201);
    expect(again.body.request_id).toBe(requestB);

    const mine = await api()
      .get('/tontines/join-requests/mine')
      .set(as('B'))
      .expect(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].tontine.id).toBe(tontineId);
  });

  it("seul l'administrateur voit et traite les demandes", async () => {
    const list = await api()
      .get(`/tontines/${tontineId}/join-requests`)
      .set(as('A'))
      .expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].user).toMatchObject({
      id: people.B.id,
      full_name: people.B.name,
    });
    expect(list.body[0].user.reliability).toBeDefined();
    expect(JSON.stringify(list.body)).not.toContain(people.B.phone);

    await api()
      .get(`/tontines/${tontineId}/join-requests`)
      .set(as('B'))
      .expect(403);
    await api()
      .post(`/tontines/join-requests/${requestB}/accept`)
      .set(as('B'))
      .expect(403);
  });

  it('refus : la personne est prévenue et peut redemander', async () => {
    const asked = await api()
      .post('/tontines/join')
      .set(as('C'))
      .send({ inviteCode: code })
      .expect(201);
    await api()
      .post(`/tontines/join-requests/${asked.body.request_id}/decline`)
      .set(as('A'))
      .expect(200);
    await api()
      .post(`/tontines/join-requests/${asked.body.request_id}/accept`)
      .set(as('A'))
      .expect(400);

    const inbox = await api().get('/notifications').set(as('C')).expect(200);
    expect(JSON.stringify(inbox.body)).toContain('Demande refusée');

    const retry = await api()
      .post('/tontines/join')
      .set(as('C'))
      .send({ inviteCode: code })
      .expect(201);
    expect(retry.body.request_id).not.toBe(asked.body.request_id);
  });

  it('acceptation : la personne devient membre', async () => {
    await api()
      .post(`/tontines/join-requests/${requestB}/accept`)
      .set(as('A'))
      .expect(200);
    await api()
      .post(`/tontines/join-requests/${requestB}/accept`)
      .set(as('A'))
      .expect(400);
    const detail = await api()
      .get(`/tontines/${tontineId}`)
      .set(as('B'))
      .expect(200);
    expect(detail.body.members).toHaveLength(2);

    const member = await api()
      .post('/tontines/join')
      .set(as('B'))
      .send({ inviteCode: code })
      .expect(201);
    expect(member.body.status).toBe('MEMBER');
  });

  it('le code se tape aussi en minuscules, sans tirets', async () => {
    const compact = code.replace(/-/g, '').toLowerCase();
    const preview = await api()
      .get(`/tontines/preview/${compact}`)
      .set(as('D'))
      .expect(200);
    expect(preview.body.id).toBe(tontineId);
  });

  it('au démarrage, les demandes sans réponse expirent', async () => {
    await api().post(`/tontines/${tontineId}/start`).set(as('A')).expect(201);
    const list = await api()
      .get(`/tontines/${tontineId}/join-requests`)
      .set(as('A'))
      .expect(200);
    expect(list.body).toHaveLength(0);
    const mine = await api()
      .get('/tontines/join-requests/mine')
      .set(as('C'))
      .expect(200);
    expect(mine.body).toHaveLength(0);
    await api()
      .post('/tontines/join')
      .set(as('D'))
      .send({ inviteCode: code })
      .expect(400);
  });

  it('essais de code limités par compte', async () => {
    // D a déjà fait 2 essais ; 3 de plus atteignent la limite de 5.
    for (let i = 0; i < 3; i++) {
      await api()
        .get('/tontines/preview/LIK-ZZZZ-ZZZZ')
        .set(as('D'))
        .expect(404);
    }
    const blocked = await api()
      .get('/tontines/preview/LIK-ZZZZ-ZZZZ')
      .set(as('D'))
      .expect(429);
    expect(blocked.body.message).toContain('Trop d’essais');
    // Un autre compte n'est pas concerné.
    await api().get('/tontines/preview/LIK-ZZZZ-ZZZZ').set(as('C')).expect(404);
  });
});
