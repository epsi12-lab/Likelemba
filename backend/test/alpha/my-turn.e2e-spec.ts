import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { joinAndAccept } from '../helpers/join';
import { AppModule } from '../../src/app.module';

/**
 * Étape 3h : dans la liste des tontines, chacun voit où il en est dans le
 * tour en cours (ce qu'il doit verser ou recevoir, ce qui attend sa décision).
 */
describe('Ma situation dans le tour en cours (e2e)', () => {
  let app: INestApplication<App>;
  const people = {
    A: { phone: '+33618000001', name: 'Admin Situation', token: '', id: '' },
    B: {
      phone: '+33618000002',
      name: 'Bénéficiaire Situation',
      token: '',
      id: '',
    },
    C: { phone: '+33618000003', name: 'Membre Situation', token: '', id: '' },
  };
  let tontineId: string;
  let cycleId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof people) => ({
    Authorization: `Bearer ${people[who].token}`,
  });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const myTurn = async (who: keyof typeof people) => {
    const res = await api().get('/tontines').set(as(who)).expect(200);
    const list = res.body.data as Array<{ id: string; my_turn: any }>;
    return list.find((t) => t.id === tontineId)!.my_turn;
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
        name: 'Famille situation',
        amount_per_member: 40,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    for (const who of ['B', 'C'] as const) {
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

  it('aucun tour avant le démarrage', async () => {
    expect(await myTurn('C')).toBeNull();
  });

  it('au démarrage : qui verse, qui reçoit, combien', async () => {
    const cycle = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    cycleId = cycle.body.id;
    expect(cycle.body.beneficiary_id).toBe(people.B.id);

    const c = await myTurn('C');
    expect(c).toMatchObject({
      cycle_id: cycleId,
      number: 1,
      role: 'PAYER',
      amount: '40.00',
      pot: '80.00',
      my_status: null,
      validated: 0,
      expected: 2,
      receipt_confirmed: false,
      pending_review: 0,
    });
    expect(c.due_at).toBeTruthy();

    const b = await myTurn('B');
    expect(b).toMatchObject({ role: 'BENEFICIARY', my_status: null });
  });

  it('les déclarations remontent chez qui doit décider', async () => {
    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(201);
    expect((await myTurn('C')).my_status).toBe('DECLARED');
    // L'admin valide les membres…
    expect((await myTurn('A')).pending_review).toBe(1);
    expect((await myTurn('B')).pending_review).toBe(0);

    const declA = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('A'))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    // … et le bénéficiaire valide l'admin.
    expect((await myTurn('B')).pending_review).toBe(1);
    expect((await myTurn('A')).pending_review).toBe(1);

    await api()
      .post(`/declarations/${declA.body.id}/validate`)
      .set(as('B'))
      .expect(200);
    const b = await myTurn('B');
    expect(b).toMatchObject({ validated: 1, pending_review: 0 });
    expect((await myTurn('A')).my_status).toBe('VALIDATED');
  });
});
