import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { joinAndAccept } from '../helpers/join';
import { AppModule } from '../../src/app.module';

/**
 * Étape 3b : registre déclaratif. Trois membres : A (admin), B, C.
 * En ordre fixe, l'admin passe en dernier : B reçoit au premier tour.
 */
describe('Déclarations de versement (e2e)', () => {
  let app: INestApplication<App>;
  const people = {
    A: { phone: '+33611000001', name: 'Alice Admin', token: '', id: '' },
    B: { phone: '+33611000002', name: 'Bruno Bénéficiaire', token: '', id: '' },
    C: { phone: '+33611000003', name: 'Chloé Cotisante', token: '', id: '' },
  };
  let tontineId: string;
  let cycleId: string;
  let declC: string;
  let declA: string;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof people) => ({
    Authorization: `Bearer ${people[who].token}`,
  });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );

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
        name: 'Famille test 3b',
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
    const cycle = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    cycleId = cycle.body.id;
    expect(cycle.body.beneficiary_id).toBe(people.B.id);
  });

  afterAll(async () => {
    await app.close();
  });

  it('le bénéficiaire ne déclare pas pour son propre tour', async () => {
    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('B'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(400);
  });

  it('refuse une date future, une date absente ou un montant envoyé par le client', async () => {
    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH', paid_on: '2999-01-01' })
      .expect(400);
    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH' })
      .expect(400);
    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH', paid_on: today(), amount: 1 })
      .expect(400);
  });

  it('enregistre la déclaration au montant de la tontine, une seule à la fois', async () => {
    const res = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({
        method: 'BANK_TRANSFER',
        paid_on: today(),
        reference: '  VIR-001  ',
      })
      .expect(201);
    expect(res.body.amount).toBe('40.00');
    expect(res.body.currency).toBe('EUR');
    expect(res.body.reference).toBe('VIR-001');
    declC = res.body.id;

    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(409);
  });

  it("l'admin demande une précision, le membre complète", async () => {
    const ask = await api()
      .post(`/declarations/${declC}/request-info`)
      .set(as('A'))
      .send({ reason: 'Quel compte as-tu utilisé ?' })
      .expect(200);
    expect(ask.body.status).toBe('NEEDS_INFO');

    await api()
      .patch(`/declarations/${declC}`)
      .set(as('B'))
      .send({ note: 'pas à moi' })
      .expect(403);
    const fix = await api()
      .patch(`/declarations/${declC}`)
      .set(as('C'))
      .send({ note: 'Compte joint de la famille' })
      .expect(200);
    expect(fix.body.status).toBe('DECLARED');
  });

  it('un refus libère la place pour une nouvelle déclaration', async () => {
    await api()
      .post(`/declarations/${declC}/refuse`)
      .set(as('A'))
      .send({})
      .expect(400); // motif obligatoire
    const refused = await api()
      .post(`/declarations/${declC}/refuse`)
      .set(as('A'))
      .send({ reason: 'Virement introuvable sur le compte' })
      .expect(200);
    expect(refused.body.status).toBe('REFUSED');

    const again = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    declC = again.body.id;
  });

  it("fil d'échanges : auteur, admin et bénéficiaire écrivent, les membres lisent", async () => {
    await api()
      .post(`/declarations/${declC}/comments`)
      .set(as('C'))
      .send({ body: 'Envoyé ce matin' })
      .expect(201);
    await api()
      .post(`/declarations/${declC}/comments`)
      .set(as('A'))
      .send({ body: 'Bien reçu, je vérifie' })
      .expect(201);
    const list = await api()
      .get(`/declarations/${declC}/comments`)
      .set(as('B'))
      .expect(200);
    expect(list.body.map((c: { body: string }) => c.body)).toEqual([
      'Envoyé ce matin',
      'Bien reçu, je vérifie',
    ]);
    expect(list.body[0].author).toEqual({
      id: people.C.id,
      full_name: people.C.name,
    });
  });

  it("le versement de l'admin est validé par le bénéficiaire seulement", async () => {
    const res = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('A'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(201);
    declA = res.body.id;

    await api()
      .post(`/declarations/${declA}/validate`)
      .set(as('A'))
      .expect(403);
    await api()
      .post(`/declarations/${declA}/validate`)
      .set(as('C'))
      .expect(403);

    const toReviewB = await api()
      .get('/declarations/to-review')
      .set(as('B'))
      .expect(200);
    expect(toReviewB.body.map((d: { id: string }) => d.id)).toEqual([declA]);

    await api()
      .post(`/declarations/${declA}/validate`)
      .set(as('B'))
      .expect(200);
  });

  it("la file « à valider » de l'admin ne contient que les versements des autres", async () => {
    const res = await api()
      .get('/declarations/to-review')
      .set(as('A'))
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(declC);
    expect(res.body[0].member.full_name).toBe(people.C.name);
    expect(res.body[0].member.phone_number).toBeUndefined();
  });

  it('la réception attend que tout soit validé', async () => {
    await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as('B'))
      .expect(400);

    const validated = await api()
      .post(`/declarations/${declC}/validate`)
      .set(as('A'))
      .expect(200);
    expect(validated.body.on_time).toBe(true);
  });

  it("une contestation du bénéficiaire bloque la réception jusqu'à la décision de l'admin", async () => {
    await api()
      .post(`/declarations/${declC}/dispute`)
      .set(as('C'))
      .send({ reason: 'Je conteste' })
      .expect(403);
    const disputed = await api()
      .post(`/declarations/${declC}/dispute`)
      .set(as('B'))
      .send({ reason: "Je n'ai rien reçu de Chloé" })
      .expect(200);
    expect(disputed.body.status).toBe('DISPUTED');

    // Le bénéficiaire a lui-même validé le versement de l'admin : pas de contestation.
    await api()
      .post(`/declarations/${declA}/dispute`)
      .set(as('B'))
      .send({ reason: 'Erreur' })
      .expect(400);

    await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as('B'))
      .expect(400);

    await api()
      .post(`/declarations/${declC}/validate`)
      .set(as('A'))
      .expect(200);
  });

  it("réception par le bénéficiaire puis clôture par l'admin", async () => {
    await api().post(`/cycles/${cycleId}/close`).set(as('A')).expect(400);

    const board = await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as('B'))
      .expect(200);
    expect(board.body.pot).toBe('80.00');
    expect(board.body.cycle.receipt_confirmed_at).toBeTruthy();

    await api().post(`/cycles/${cycleId}/close`).set(as('C')).expect(403);
    const closed = await api()
      .post(`/cycles/${cycleId}/close`)
      .set(as('A'))
      .expect(200);
    expect(closed.body.next_cycle.beneficiary_id).toBe(people.C.id);

    await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(400); // tour clôturé
  });

  it("le fil d'activité retrace le tour", async () => {
    const res = await api()
      .get(`/tontines/${tontineId}/activity`)
      .query({ limit: 50 })
      .set(as('C'))
      .expect(200);
    const types = (res.body as Array<{ type: string }>).map((e) => e.type);
    for (const type of [
      'MEMBER_JOINED',
      'TONTINE_STARTED',
      'DECLARATION_SUBMITTED',
      'INFO_REQUESTED',
      'DECLARATION_REFUSED',
      'DECLARATION_VALIDATED',
      'DECLARATION_DISPUTED',
      'RECEIPT_CONFIRMED',
      'CYCLE_CLOSED',
    ]) {
      expect(types).toContain(type);
    }
    expect(types[0]).toBe('CYCLE_CLOSED'); // du plus récent au plus ancien
  });

  it('historique personnel des déclarations', async () => {
    const res = await api().get('/declarations/mine').set(as('C')).expect(200);
    expect(res.body.total).toBe(2);
    expect(
      (res.body.data as Array<{ status: string }>).map((d) => d.status).sort(),
    ).toEqual(['REFUSED', 'VALIDATED']);
    expect(res.body.data[0].tontine.name).toBe('Famille test 3b');

    const lastYear = await api()
      .get('/declarations/mine')
      .query({ year: new Date().getFullYear() - 1 })
      .set(as('C'))
      .expect(200);
    expect(lastYear.body.total).toBe(0);
  });
});
