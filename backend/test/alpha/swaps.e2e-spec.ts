import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { joinAndAccept } from '../helpers/join';
import { AppModule } from '../../src/app.module';

/**
 * Étape 3d : échanges de tours et ponctualité.
 * Quatre membres : A (admin), B, C, D, en ordre fixe.
 */
describe('Échanges de tours et ponctualité (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const people = {
    A: { phone: '+33613000001', name: 'Admin Échanges', token: '', id: '' },
    B: { phone: '+33613000002', name: 'Membre B', token: '', id: '' },
    C: { phone: '+33613000003', name: 'Membre C', token: '', id: '' },
    D: { phone: '+33613000004', name: 'Membre D', token: '', id: '' },
  };
  type Who = keyof typeof people;
  let tontineId: string;
  let cycleId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${people[who].token}` });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const requestSwap = (from: Who, to: Who) =>
    api()
      .post(`/tontines/${tontineId}/swaps`)
      .set(as(from))
      .send({ target_user_id: people[to].id, message: 'Mariage en juin' });
  const rotation = async () => {
    const res = await api()
      .get(`/tontines/${tontineId}`)
      .set(as('B'))
      .expect(200);
    return (res.body.rotation as Array<{ user_id: string; turn: number }>).map(
      (t) =>
        Object.entries(people).find(([, p]) => p.id === t.user_id)?.[0] ?? '?',
    );
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.query(`DELETE FROM "users" WHERE "phone_number" = ANY($1)`, [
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
        name: 'Famille échanges',
        amount_per_member: 30,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    for (const who of ['B', 'C', 'D'] as const) {
      await joinAndAccept(
        app.getHttpServer(),
        as(who),
        as('A'),
        tontine.body.invite_code,
      );
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it("annonce l'ordre de passage, administrateur en dernier", async () => {
    expect(await rotation()).toEqual(['B', 'C', 'D', 'A']);
  });

  it("refuse l'échange avec l'administrateur ou avec soi-même", async () => {
    await requestSwap('B', 'A').expect(400);
    await requestSwap('B', 'B').expect(400);
  });

  it('une demande à la fois par membre', async () => {
    const res = await requestSwap('B', 'C').expect(201);
    expect(res.body.status).toBe('PENDING_TARGET');
    expect(res.body.target.full_name).toBe(people.C.name);
    await requestSwap('B', 'D').expect(409);
    await requestSwap('D', 'C').expect(409);
  });

  it("accord du membre puis approbation de l'admin : les tours sont inversés", async () => {
    const list = await api()
      .get(`/tontines/${tontineId}/swaps`)
      .set(as('C'))
      .expect(200);
    const swapId = list.body[0].id;

    await api().post(`/swaps/${swapId}/approve`).set(as('A')).expect(400); // C n'a pas encore accepté
    await api().post(`/swaps/${swapId}/accept`).set(as('B')).expect(403);
    const accepted = await api()
      .post(`/swaps/${swapId}/accept`)
      .set(as('C'))
      .expect(200);
    expect(accepted.body.status).toBe('PENDING_ADMIN');

    await api().post(`/swaps/${swapId}/approve`).set(as('C')).expect(403);
    const approved = await api()
      .post(`/swaps/${swapId}/approve`)
      .set(as('A'))
      .expect(200);
    expect(approved.body.status).toBe('APPROVED');
    expect(await rotation()).toEqual(['C', 'B', 'D', 'A']);
  });

  it("le premier tour suit l'ordre échangé ; un tour commencé ne s'échange plus", async () => {
    const cycle = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    cycleId = cycle.body.id;
    expect(cycle.body.beneficiary_id).toBe(people.C.id);
    await requestSwap('B', 'C').expect(400);
  });

  it('le membre sollicité peut refuser, le demandeur peut annuler', async () => {
    const first = await requestSwap('B', 'D').expect(201);
    const declined = await api()
      .post(`/swaps/${first.body.id}/decline`)
      .set(as('D'))
      .send({ reason: 'Je préfère garder mon tour' })
      .expect(200);
    expect(declined.body.status).toBe('DECLINED');
    expect(declined.body.decision_reason).toBe('Je préfère garder mon tour');

    const second = await requestSwap('B', 'D').expect(201);
    await api()
      .post(`/swaps/${second.body.id}/cancel`)
      .set(as('D'))
      .expect(403);
    await api()
      .post(`/swaps/${second.body.id}/cancel`)
      .set(as('B'))
      .expect(200);
    await api()
      .post(`/swaps/${second.body.id}/accept`)
      .set(as('D'))
      .expect(400);
  });

  it("l'administrateur peut refuser un échange, avec un motif", async () => {
    const swap = await requestSwap('D', 'B').expect(201);
    await api().post(`/swaps/${swap.body.id}/accept`).set(as('B')).expect(200);
    await api()
      .post(`/swaps/${swap.body.id}/reject`)
      .set(as('A'))
      .send({})
      .expect(400);
    const rejected = await api()
      .post(`/swaps/${swap.body.id}/reject`)
      .set(as('A'))
      .send({ reason: 'Tour de B déjà annoncé à la famille' })
      .expect(200);
    expect(rejected.body.status).toBe('REJECTED');
    expect(await rotation()).toEqual(['C', 'B', 'D', 'A']);
  });

  it('les échanges apparaissent dans le fil d’activité', async () => {
    const res = await api()
      .get(`/tontines/${tontineId}/activity`)
      .query({ limit: 100 })
      .set(as('D'))
      .expect(200);
    const types = (res.body as Array<{ type: string }>).map((e) => e.type);
    for (const t of [
      'SWAP_REQUESTED',
      'SWAP_ACCEPTED',
      'SWAP_APPROVED',
      'SWAP_DECLINED',
      'SWAP_CANCELLED',
      'SWAP_REJECTED',
    ]) {
      expect(types).toContain(t);
    }
  });

  describe('ponctualité', () => {
    it('« nouveau » sans versement validé', async () => {
      const me = await api().get('/users/me').set(as('B')).expect(200);
      expect(me.body.reliability).toEqual({ on_time: 0, total: 0, rate: null });
      expect(me.body.trust_score).toBeUndefined();
    });

    it('à l’heure jusqu’à la fin du délai de grâce, en retard après', async () => {
      const declare = async (who: Who) =>
        (
          await api()
            .post(`/cycles/${cycleId}/declarations`)
            .set(as(who))
            .send({ method: 'CASH', paid_on: today() })
            .expect(201)
        ).body.id as string;

      const declB = await declare('B');
      await api()
        .post(`/declarations/${declB}/validate`)
        .set(as('A'))
        .expect(200);

      // Délai de grâce écoulé hier : un paiement daté d'aujourd'hui est en retard.
      await db.query(
        `UPDATE "cycles" SET "due_at" = now() - interval '4 days', "grace_until" = now() - interval '1 day' WHERE "id" = $1`,
        [cycleId],
      );
      const declD = await declare('D');
      await api()
        .post(`/declarations/${declD}/validate`)
        .set(as('A'))
        .expect(200);

      const board = await api()
        .get(`/cycles/${cycleId}/board`)
        .set(as('C'))
        .expect(200);
      const reliability = (who: Who) =>
        board.body.contributors.find(
          (c: { user_id: string }) => c.user_id === people[who].id,
        ).reliability;
      expect(reliability('B')).toEqual({ on_time: 1, total: 1, rate: 100 });
      expect(reliability('D')).toEqual({ on_time: 0, total: 1, rate: 0 });
      expect(reliability('A')).toEqual({ on_time: 0, total: 0, rate: null });

      const tontine = await api()
        .get(`/tontines/${tontineId}`)
        .set(as('B'))
        .expect(200);
      const memberB = tontine.body.members.find(
        (m: { user_id: string }) => m.user_id === people.B.id,
      );
      expect(memberB.user.reliability.rate).toBe(100);
    });
  });

  it("le tirage au sort n'accepte pas d'échange", async () => {
    const random = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: 'Tirage',
        amount_per_member: 10,
        currency: 'EUR',
        frequency: 'WEEKLY',
        selection_method: 'RANDOM',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    for (const who of ['B', 'C'] as const) {
      await joinAndAccept(
        app.getHttpServer(),
        as(who),
        as('A'),
        random.body.invite_code,
      );
    }
    await api()
      .post(`/tontines/${random.body.id}/swaps`)
      .set(as('B'))
      .send({ target_user_id: people.C.id })
      .expect(400);
  });
});
