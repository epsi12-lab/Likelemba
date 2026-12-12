import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { joinAndAccept } from '../helpers/join';

/**
 * Saisons : une tontine terminée est relancée par son administrateur avec
 * les mêmes personnes. Chacun accepte ou refuse ; sans réponse au démarrage,
 * l'invitation expire. Chaque saison garde son propre historique.
 */
describe('Saisons (e2e)', () => {
  let app: INestApplication<App>;
  const PIN = '582014';
  const people = {
    A: { phone: '+33613000001', name: 'Jean Kabongo Mbuyi', token: '', id: '' },
    B: { phone: '+33613000002', name: 'Marie Ilunga', token: '', id: '' },
    C: { phone: '+33613000003', name: 'Paul Tshibanda', token: '', id: '' },
    E: { phone: '+33613000005', name: 'Joseph Mukendi', token: '', id: '' },
    D: { phone: '+33613000004', name: 'Esther Ngalula', token: '', id: '' },
  };
  type Who = keyof typeof people;
  let first: string;
  let second: string;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${people[who].token}` });
  const nameOf = (id: string) =>
    Object.entries(people).find(([, p]) => p.id === id)?.[0] ?? '?';
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const detail = async (id: string, who: Who) =>
    (await api().get(`/tontines/${id}`).set(as(who)).expect(200)).body;
  const mine = async (who: Who) =>
    (
      await api()
        .get('/tontines/season-invitations/mine')
        .set(as(who))
        .expect(200)
    ).body as { id: string; tontine: { id: string; season: number } }[];

  /** Joue un tour complet : versements, validations, réception, clôture. */
  const playRound = async (cycleId: string, members: Who[]) => {
    const board = (
      await api().get(`/cycles/${cycleId}/board`).set(as('A')).expect(200)
    ).body;
    const beneficiary = nameOf(board.cycle.beneficiary.id) as Who;
    for (const payer of members.filter((m) => m !== beneficiary)) {
      const decl = await api()
        .post(`/cycles/${cycleId}/declarations`)
        .set(as(payer))
        .send({ method: 'CASH', paid_on: today() })
        .expect(201);
      await api()
        .post(`/declarations/${decl.body.id}/validate`)
        .set(as(payer === 'A' ? beneficiary : 'A'))
        .expect(200);
    }
    await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as(beneficiary))
      .expect(200);
    const closed = await api()
      .post(`/cycles/${cycleId}/close`)
      .set(as('A'))
      .expect(200);
    return closed.body.next_cycle as { id: string } | null;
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
        name: 'Famille saisons',
        amount_per_member: 20,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    first = tontine.body.id;
    for (const who of ['B', 'C', 'E'] as const) {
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

  it('une tontine se relance seulement terminée, et par son administrateur', async () => {
    const start = await api()
      .post(`/tontines/${first}/start`)
      .set(as('A'))
      .expect(201);
    const early = await api()
      .post(`/tontines/${first}/relaunch`)
      .set(as('A'))
      .expect(400);
    expect(early.body.message).toContain('tours terminés');

    let cycle: { id: string } | null = start.body;
    while (cycle) cycle = await playRound(cycle.id, ['A', 'B', 'C', 'E']);
    expect((await detail(first, 'A')).status).toBe('COMPLETED');

    await api().post(`/tontines/${first}/relaunch`).set(as('B')).expect(403);
    expect((await detail(first, 'A')).seasons.can_relaunch).toBe(true);
    expect((await detail(first, 'B')).seasons.can_relaunch).toBe(false);
  });

  it('la relance crée la saison 2 et invite les anciens membres', async () => {
    const res = await api()
      .post(`/tontines/${first}/relaunch`)
      .set(as('A'))
      .expect(201);
    expect(res.body).toMatchObject({ season: 2, invited: 3 });
    second = res.body.id;

    const again = await api()
      .post(`/tontines/${first}/relaunch`)
      .set(as('A'))
      .expect(400);
    expect(again.body.message).toContain('existe déjà');

    const season = await detail(second, 'A');
    expect(season).toMatchObject({
      status: 'PENDING',
      season: 2,
      series_id: first,
      previous_id: first,
      name: 'Famille saisons',
      selection_method: 'FIXED',
    });
    expect(season.invite_code).toMatch(/^LIK-/);
    expect(season.members).toHaveLength(1);
    expect(season.seasons.previous).toMatchObject({ id: first, season: 1 });
    expect((await detail(first, 'A')).seasons).toMatchObject({
      next: { id: second, season: 2 },
      can_relaunch: false,
    });

    const invited = await mine('B');
    expect(invited).toHaveLength(1);
    expect(invited[0].tontine).toMatchObject({ id: second, season: 2 });
    await api().get(`/tontines/${second}`).set(as('B')).expect(403);
  });

  it('chacun accepte ou refuse, une seule fois', async () => {
    const [b] = await mine('B');
    const [c] = await mine('C');
    await api()
      .post(`/tontines/season-invitations/${b.id}/accept`)
      .set(as('A'))
      .expect(404);
    await api()
      .post(`/tontines/season-invitations/${b.id}/accept`)
      .set(as('B'))
      .expect(200);
    await api()
      .post(`/tontines/season-invitations/${c.id}/decline`)
      .set(as('C'))
      .expect(200);
    const twice = await api()
      .post(`/tontines/season-invitations/${c.id}/accept`)
      .set(as('C'))
      .expect(400);
    expect(twice.body.message).toContain('déjà répondu');

    const list = (
      await api()
        .get(`/tontines/${second}/season-invitations`)
        .set(as('A'))
        .expect(200)
    ).body as { status: string; user: { id: string } }[];
    expect(
      Object.fromEntries(list.map((i) => [nameOf(i.user.id), i.status])),
    ).toEqual({ B: 'ACCEPTED', C: 'DECLINED', E: 'PENDING' });
    await api()
      .get(`/tontines/${second}/season-invitations`)
      .set(as('B'))
      .expect(403);

    const season = await detail(second, 'B');
    expect(
      season.rotation.map((t: { user_id: string }) => nameOf(t.user_id)),
    ).toEqual(['B', 'A']);
    expect(season.seasons.previous).toMatchObject({ id: first });
    expect((await detail(first, 'C')).seasons.next).toBeNull();
  });

  it('un nouveau venu entre avec le code, à la suite', async () => {
    const season = await detail(second, 'A');
    await joinAndAccept(
      app.getHttpServer(),
      as('D'),
      as('A'),
      season.invite_code,
    );
    const rotation = (await detail(second, 'A')).rotation.map(
      (t: { user_id: string }) => nameOf(t.user_id),
    );
    expect(rotation).toEqual(['B', 'D', 'A']);
  });

  it("au démarrage, l'invitation sans réponse expire", async () => {
    const start = await api()
      .post(`/tontines/${second}/start`)
      .set(as('A'))
      .expect(201);
    expect(start.body.beneficiary_id).toBe(people.B.id);
    expect(await mine('E')).toEqual([]);
    const list = (
      await api()
        .get(`/tontines/${second}/season-invitations`)
        .set(as('A'))
        .expect(200)
    ).body as { status: string; user: { id: string } }[];
    expect(list.find((i) => i.user.id === people.E.id)?.status).toBe('EXPIRED');
  });

  it('notifications et fil d’activité', async () => {
    const types = async (who: Who) =>
      (
        await api()
          .get('/notifications')
          .query({ limit: 100 })
          .set(as(who))
          .expect(200)
      ).body.items.map((n: { type: string }) => n.type);
    expect(await types('B')).toContain('SEASON_INVITED');
    expect(
      (await types('A')).filter((t: string) => t === 'SEASON_ANSWERED'),
    ).toHaveLength(2);
    const activity = (
      await api().get(`/tontines/${second}/activity`).set(as('A')).expect(200)
    ).body;
    const kinds = ((activity.items ?? activity) as { type: string }[]).map(
      (e) => e.type,
    );
    expect(kinds).toEqual(
      expect.arrayContaining([
        'SEASON_CREATED',
        'SEASON_DECLINED',
        'MEMBER_JOINED',
      ]),
    );
  });
});
