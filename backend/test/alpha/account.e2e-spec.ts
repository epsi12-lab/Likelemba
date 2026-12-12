import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import sharp from 'sharp';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { FILE_STORAGE } from '../../src/modules/storage/file-storage';
import { joinAndAccept } from '../helpers/join';
import { MemoryFileStorage } from '../../src/modules/storage/memory-file-storage';

/**
 * Étape 3f : chiffres du profil et suppression du compte. Une tontine à deux
 * est menée jusqu'au bout pour vérifier ce qui reste après la suppression.
 */
describe('Profil et suppression du compte (e2e)', () => {
  let app: INestApplication<App>;
  let storage: MemoryFileStorage;
  const PIN = '582014';
  const people = {
    A: { phone: '+33617000001', name: 'Admin Compte', token: '', id: '' },
    B: { phone: '+33617000002', name: 'Membre Compte', token: '', id: '' },
  };
  let tontineId: string;
  let declB: string;
  let firstCycleId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof people) => ({
    Authorization: `Bearer ${people[who].token}`,
  });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );

  /** Déclare, valide, confirme et clôt un tour ; renvoie le tour suivant. */
  const playTurn = async (
    cycleId: string,
    payer: 'A' | 'B',
    validator: 'A' | 'B',
    beneficiary: 'A' | 'B',
    withProof = false,
  ) => {
    const decl = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as(payer))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    if (withProof) {
      const photo = await sharp({
        create: { width: 400, height: 300, channels: 3, background: '#2a6' },
      })
        .jpeg()
        .toBuffer();
      await api()
        .post(`/declarations/${decl.body.id}/proofs`)
        .set(as(payer))
        .attach('file', photo, {
          filename: 'capture.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
    }
    await api()
      .post(`/declarations/${decl.body.id}/validate`)
      .set(as(validator))
      .expect(200);
    await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as(beneficiary))
      .expect(200);
    const closed = await api()
      .post(`/cycles/${cycleId}/close`)
      .set(as('A'))
      .expect(200);
    return {
      declarationId: decl.body.id as string,
      next: closed.body.next_cycle as { id: string } | null,
    };
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    storage = app.get<MemoryFileStorage>(FILE_STORAGE);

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
        name: 'Famille compte',
        amount_per_member: 30,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    tontineId = tontine.body.id;
    await joinAndAccept(
      app.getHttpServer(),
      as('B'),
      as('A'),
      tontine.body.invite_code,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('le profil donne les vrais chiffres', async () => {
    const res = await api().get('/users/me').set(as('B')).expect(200);
    expect(res.body.stats).toEqual({
      active_tontines: 1,
      completed_tontines: 0,
      turns_received: 0,
    });
  });

  it('refuse la suppression tant que la tontine est en cours', async () => {
    const res = await api()
      .delete('/users/me')
      .set(as('B'))
      .send({ pin: PIN })
      .expect(409);
    expect(res.body.message).toContain('Famille compte');
  });

  it('exige le bon PIN', async () => {
    await api()
      .delete('/users/me')
      .set(as('B'))
      .send({ pin: '000000' })
      .expect(401);
    await api().delete('/users/me').set(as('B')).send({}).expect(400);
  });

  it('mène la tontine à son terme', async () => {
    const first = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    firstCycleId = first.body.id;
    // L'admin passe en dernier : B reçoit d'abord, puis A.
    const turn1 = await playTurn(first.body.id, 'A', 'B', 'B');
    expect(turn1.next).toBeTruthy();
    const turn2 = await playTurn(turn1.next!.id, 'B', 'A', 'A', true);
    expect(turn2.next).toBeNull();
    declB = turn2.declarationId;

    const res = await api().get('/users/me').set(as('B')).expect(200);
    expect(res.body.stats).toEqual({
      active_tontines: 0,
      completed_tontines: 1,
      turns_received: 1,
    });
  });

  it("une tontine terminée ne se modifie plus, même par l'administrateur", async () => {
    const res = await api()
      .patch(`/tontines/${tontineId}`)
      .set(as('A'))
      .send({ name: 'Nouveau nom' })
      .expect(400);
    expect(res.body.message).toContain('terminée');
    const detail = await api()
      .get(`/tontines/${tontineId}`)
      .set(as('A'))
      .expect(200);
    expect(detail.body.name).toBe('Famille compte');
  });

  it("le numéro n'est transmis qu'à son titulaire", async () => {
    const me = await api().get('/users/me').set(as('B')).expect(200);
    expect(me.body.phone_number).toBe(people.B.phone);

    const seenByA = await Promise.all([
      api().get(`/tontines/${tontineId}`).set(as('A')).expect(200),
      api().get('/tontines').set(as('A')).expect(200),
      api()
        .get(`/tontines/${tontineId}/activity`)
        .query({ limit: 50 })
        .set(as('A'))
        .expect(200),
      api().get(`/cycles/${firstCycleId}/board`).set(as('A')).expect(200),
    ]);
    for (const res of seenByA) {
      expect(JSON.stringify(res.body)).not.toContain(people.B.phone);
      expect(JSON.stringify(res.body)).not.toContain('phone_number');
    }
  });

  it('supprime et anonymise le compte', async () => {
    const proofsBefore = [...storage.files.keys()].filter((k) =>
      k.includes(`/${declB}/`),
    );
    expect(proofsBefore).toHaveLength(1);

    await api().delete('/users/me').set(as('B')).send({ pin: PIN }).expect(204);

    // Session révoquée, connexion impossible, numéro libéré.
    await api().get('/users/me').set(as('B')).expect(401);
    await api()
      .post('/auth/login')
      .send({ phone_number: people.B.phone, pin: PIN })
      .expect(401);
    expect(
      [...storage.files.keys()].filter((k) => k.includes(`/${declB}/`)),
    ).toHaveLength(0);

    // L'historique reste lisible pour l'autre membre, sans nom ni numéro.
    const [row] = await app
      .get(DataSource)
      .query(
        `SELECT full_name, phone_number, deleted_at FROM users WHERE id = $1`,
        [people.B.id],
      );
    expect(row.full_name).toBe('Compte supprimé');
    expect(row.phone_number).toBe(`supprime:${people.B.id}`);
    expect(row.deleted_at).toBeTruthy();
    const members = await api()
      .get(`/tontines/${tontineId}`)
      .set(as('A'))
      .expect(200);
    expect(JSON.stringify(members.body)).not.toContain(people.B.phone);

    // Le même numéro peut ouvrir un nouveau compte.
    await api()
      .post('/auth/register')
      .send({ phone_number: people.B.phone, full_name: 'Nouveau', pin: PIN })
      .expect(201);
  });
});
