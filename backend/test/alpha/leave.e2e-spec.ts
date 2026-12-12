import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { joinAndAccept } from '../helpers/join';

/**
 * Quitter une tontine : libre avant le démarrage ; en cours, seulement à jour
 * du tour en cours, hors bénéficiaire, et jamais après avoir reçu la cagnotte
 * (on doit encore sa part aux autres). L'administrateur ne la quitte pas.
 */
describe('Quitter une tontine (e2e)', () => {
  let app: INestApplication<App>;
  const PIN = '582014';
  const people = {
    A: { phone: '+33616000001', name: 'Jean Kabongo Mbuyi', token: '', id: '' },
    B: { phone: '+33616000002', name: 'Marie Ilunga', token: '', id: '' },
    C: { phone: '+33616000003', name: 'Paul Tshibanda', token: '', id: '' },
    D: { phone: '+33616000004', name: 'Esther Ngalula', token: '', id: '' },
    E: { phone: '+33616000005', name: 'Joseph Mukendi', token: '', id: '' },
  };
  type Who = keyof typeof people;
  let tontineId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${people[who].token}` });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const leave = (who: Who) =>
    api().post(`/tontines/${tontineId}/leave`).set(as(who));
  const declare = async (cycleId: string, payer: Who, validator: Who) => {
    const decl = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as(payer))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    await api()
      .post(`/declarations/${decl.body.id}/validate`)
      .set(as(validator))
      .expect(200);
  };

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
        .send({ phone_number: person.phone, full_name: person.name, pin: PIN })
        .expect(201);
      person.token = res.body.access_token;
      person.id = res.body.user.id;
    }

    const tontine = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: 'Famille départ',
        amount_per_member: 20,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    for (const who of ['B', 'C', 'D', 'E'] as const) {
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

  it('avant le démarrage, un membre part librement', async () => {
    await leave('E').expect(201);
    await api().get(`/tontines/${tontineId}`).set(as('E')).expect(403);
  });

  it("l'administrateur ne quitte pas sa tontine", async () => {
    const res = await leave('A').expect(400);
    expect(res.body.message).toContain("L'administrateur");
  });

  let cycle1: string;
  it('en cours : refusé sans versement validé, et au bénéficiaire du tour', async () => {
    const start = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    cycle1 = start.body.id;
    expect(start.body.beneficiary_id).toBe(people.B.id);

    const unpaid = await leave('C').expect(400);
    expect(unpaid.body.message).toContain('doit être validé');
    const beneficiary = await leave('B').expect(400);
    expect(beneficiary.body.message).toContain('bénéficiaire');
  });

  let cycle2: string;
  it('après avoir reçu la cagnotte, on reste jusqu’au dernier tour', async () => {
    await declare(cycle1, 'C', 'A');
    await declare(cycle1, 'D', 'A');
    await declare(cycle1, 'A', 'B');
    await api()
      .post(`/cycles/${cycle1}/confirm-receipt`)
      .set(as('B'))
      .expect(200);
    const closed = await api()
      .post(`/cycles/${cycle1}/close`)
      .set(as('A'))
      .expect(200);
    cycle2 = closed.body.next_cycle.id;

    // B a reçu au tour 1 : même à jour du tour 2, il ne part pas.
    await declare(cycle2, 'B', 'A');
    const res = await leave('B').expect(400);
    expect(res.body.message).toContain('déjà reçu la cagnotte');
  });

  it('un membre à jour, qui n’a pas encore reçu, peut partir', async () => {
    await declare(cycle2, 'D', 'A');
    await leave('D').expect(201);

    const detail = await api()
      .get(`/tontines/${tontineId}`)
      .set(as('A'))
      .expect(200);
    expect(
      detail.body.members.map((m: { user_id: string }) => m.user_id),
    ).not.toContain(people.D.id);
    const activity = await api()
      .get(`/tontines/${tontineId}/activity`)
      .set(as('A'))
      .expect(200);
    const items = (activity.body.items ?? activity.body) as {
      type: string;
    }[];
    expect(items.some((e) => e.type === 'MEMBER_LEFT')).toBe(true);
  });
});
