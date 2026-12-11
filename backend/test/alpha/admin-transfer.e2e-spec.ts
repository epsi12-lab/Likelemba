import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { joinAndAccept } from '../helpers/join';

/**
 * Transmission du rôle d'administrateur : réservée à l'administrateur,
 * confirmée par son PIN, vers un membre de la tontine. Les deux membres
 * échangent leur place dans l'ordre fixe ; les autres gardent la leur.
 */
describe("Transmission de l'administration (e2e)", () => {
  let app: INestApplication<App>;
  const PIN = '582014';
  const people = {
    A: { phone: '+33615000001', name: 'Jean Kabongo Mbuyi', token: '', id: '' },
    B: {
      phone: '+33615000002',
      name: 'Marie Ilunga Kasongo',
      token: '',
      id: '',
    },
    C: {
      phone: '+33615000003',
      name: 'Paul Tshibanda Mulumba',
      token: '',
      id: '',
    },
    D: {
      phone: '+33615000004',
      name: 'Esther Ngalula Banza',
      token: '',
      id: '',
    },
  };
  let tontineId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof people) => ({
    Authorization: `Bearer ${people[who].token}`,
  });
  const nameOf = (id: string) =>
    Object.entries(people).find(([, p]) => p.id === id)?.[0] ?? '?';
  const detail = async (who: keyof typeof people = 'C') =>
    (await api().get(`/tontines/${tontineId}`).set(as(who)).expect(200)).body;
  const transfer = (from: keyof typeof people, to: string, pin = PIN) =>
    api()
      .post(`/tontines/${tontineId}/transfer-admin`)
      .set(as(from))
      .send({ user_id: to, pin });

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
        name: 'Famille transmission',
        amount_per_member: 20,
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

  it("ordre de départ : l'administrateur passe en dernier", async () => {
    const body = await detail();
    expect(
      body.rotation.map((t: { user_id: string }) => nameOf(t.user_id)),
    ).toEqual(['B', 'C', 'A']);
  });

  it('refusée à un membre, avec un mauvais PIN, vers soi-même ou un non-membre', async () => {
    await transfer('B', people.C.id).expect(403);
    await transfer('A', people.B.id, '000000').expect(401);
    await transfer('A', people.A.id).expect(400);
    await transfer('A', people.D.id).expect(404);
    expect((await detail()).creator_id).toBe(people.A.id);
  });

  it('transmet le rôle et échange les deux places seulement', async () => {
    await transfer('A', people.B.id).expect(200);

    const body = await detail();
    expect(body.creator_id).toBe(people.B.id);
    const roleOf = (id: string) =>
      body.members.find((m: { user_id: string }) => m.user_id === id)?.role;
    expect(roleOf(people.B.id)).toBe('ADMIN');
    expect(roleOf(people.A.id)).toBe('MEMBER');
    expect(
      body.rotation.map((t: { user_id: string }) => nameOf(t.user_id)),
    ).toEqual(['A', 'C', 'B']);
  });

  it("l'ancien administrateur n'a plus la main, le nouveau oui", async () => {
    await transfer('A', people.C.id).expect(403);
    await api()
      .post(`/tontines/${tontineId}/regenerate-invite`)
      .set(as('B'))
      .expect(201);
  });

  it('prévient le nouvel administrateur et les autres membres', async () => {
    const typesOf = async (who: keyof typeof people) =>
      (
        await api()
          .get('/notifications')
          .query({ limit: 100 })
          .set(as(who))
          .expect(200)
      ).body.items
        .filter((n: { type: string }) => n.type === 'ADMIN_TRANSFERRED')
        .map((n: { title: string }) => n.title);
    expect(await typesOf('B')).toEqual([
      'Vous administrez Famille transmission',
    ]);
    expect(await typesOf('C')).toEqual([
      'Nouvel administrateur · Famille transmission',
    ]);
    expect(await typesOf('A')).toEqual([]);
  });

  it("apparaît dans le fil d'activité", async () => {
    const res = await api()
      .get(`/tontines/${tontineId}/activity`)
      .set(as('C'))
      .expect(200);
    const items = (res.body.items ?? res.body) as { type: string }[];
    expect(items.some((e) => e.type === 'ADMIN_TRANSFERRED')).toBe(true);
  });
});
