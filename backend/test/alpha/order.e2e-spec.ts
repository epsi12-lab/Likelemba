import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { joinAndAccept } from '../helpers/join';

/**
 * Ordre fixe : l'administrateur range les autres membres avant le démarrage
 * et garde le dernier tour. Le premier tour suit cet ordre.
 */
describe("Ordre de passage choisi par l'administrateur (e2e)", () => {
  let app: INestApplication<App>;
  const PIN = '582014';
  const people = {
    A: { phone: '+33614000001', name: 'Jean Kabongo Mbuyi', token: '', id: '' },
    B: { phone: '+33614000002', name: 'Marie Ilunga', token: '', id: '' },
    C: { phone: '+33614000003', name: 'Paul Tshibanda', token: '', id: '' },
    D: { phone: '+33614000004', name: 'Esther Ngalula', token: '', id: '' },
    E: { phone: '+33614000005', name: 'Joseph Mukendi', token: '', id: '' },
  };
  type Who = keyof typeof people;
  let tontineId: string;
  let inviteCode: string;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${people[who].token}` });
  const ids = (...who: Who[]) => who.map((w) => people[w].id);
  const nameOf = (id: string) =>
    Object.entries(people).find(([, p]) => p.id === id)?.[0] ?? '?';
  const setOrder = (who: Who, userIds: string[], id = tontineId) =>
    api().put(`/tontines/${id}/order`).set(as(who)).send({ user_ids: userIds });
  const rotation = async () =>
    (
      await api().get(`/tontines/${tontineId}`).set(as('B')).expect(200)
    ).body.rotation.map((t: { user_id: string }) => nameOf(t.user_id));

  const create = async (selection: 'FIXED' | 'RANDOM') => {
    const res = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: `Famille ordre ${selection}`,
        amount_per_member: 20,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: selection,
        timezone: 'Europe/Paris',
      })
      .expect(201);
    return res.body as { id: string; invite_code: string };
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
    const tontine = await create('FIXED');
    tontineId = tontine.id;
    inviteCode = tontine.invite_code;
    for (const who of ['B', 'C', 'D'] as const) {
      await joinAndAccept(app.getHttpServer(), as(who), as('A'), inviteCode);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it("par défaut : ordre d'arrivée, administrateur en dernier", async () => {
    expect(await rotation()).toEqual(['B', 'C', 'D', 'A']);
  });

  it('refusé à un membre et pour une liste incorrecte', async () => {
    await setOrder('B', ids('D', 'B', 'C')).expect(403);
    await setOrder('A', ids('C', 'B')).expect(400);
    await setOrder('A', ids('D', 'B', 'C', 'A')).expect(400);
    await setOrder('A', ids('D', 'B', 'E')).expect(400);
    await setOrder('A', ids('D', 'B', 'B')).expect(400);
    expect(await rotation()).toEqual(['B', 'C', 'D', 'A']);
  });

  it("l'administrateur range les membres et garde le dernier tour", async () => {
    const res = await setOrder('A', ids('D', 'B', 'C')).expect(200);
    expect(
      res.body.rotation.map((t: { user_id: string }) => nameOf(t.user_id)),
    ).toEqual(['D', 'B', 'C', 'A']);
    expect(await rotation()).toEqual(['D', 'B', 'C', 'A']);
  });

  it("un nouveau membre s'ajoute avant l'administrateur", async () => {
    await joinAndAccept(app.getHttpServer(), as('E'), as('A'), inviteCode);
    expect(await rotation()).toEqual(['D', 'B', 'C', 'E', 'A']);
  });

  it('le premier tour suit cet ordre, qui ne change plus ensuite', async () => {
    const start = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    expect(start.body.beneficiary_id).toBe(people.D.id);
    const res = await setOrder('A', ids('B', 'C', 'D', 'E')).expect(400);
    expect(res.body.message).toContain('démarrée');
  });

  it('sans objet pour un tirage au sort', async () => {
    const random = await create('RANDOM');
    const res = await setOrder('A', [], random.id).expect(400);
    expect(res.body.message).toContain('tire ses bénéficiaires au sort');
  });
});
