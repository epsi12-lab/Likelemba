import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import {
  LogPushSender,
  PUSH_SENDER,
} from '../../src/modules/notifications/push-sender';
import { joinAndAccept } from '../helpers/join';
import { RemindersService } from '../../src/modules/notifications/reminders.service';

/**
 * Étape 3e : centre de notifications, push et rappels.
 * A (admin), B (bénéficiaire du premier tour), C (cotisant).
 */
describe('Notifications (e2e)', () => {
  let app: INestApplication<App>;
  let push: LogPushSender;
  let reminders: RemindersService;
  const people = {
    A: { phone: '+33614000001', name: 'Alice Notif', token: '', id: '' },
    B: { phone: '+33614000002', name: 'Bruno Notif', token: '', id: '' },
    C: { phone: '+33614000003', name: 'Chloé Notif', token: '', id: '' },
  };
  type Who = keyof typeof people;
  const deviceA = 'appareil-alice-'.padEnd(152, 'x');
  let tontineId: string;
  let cycleId: string;
  let dueAt: Date;
  let graceUntil: Date;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${people[who].token}` });
  const today = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    );
  const inbox = async (who: Who) =>
    (
      await api()
        .get('/notifications')
        .query({ limit: 100 })
        .set(as(who))
        .expect(200)
    ).body as {
      items: {
        id: string;
        type: string;
        title: string;
        body: string;
        read: boolean;
        data: Record<string, string>;
      }[];
      unread: number;
    };
  const types = async (who: Who) => (await inbox(who)).items.map((n) => n.type);
  const pushesTo = (token: string) =>
    push.sent.filter((p) => p.tokens.includes(token));

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    push = app.get<LogPushSender>(PUSH_SENDER);
    expect(push).toBeInstanceOf(LogPushSender);
    reminders = app.get(RemindersService);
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
  });

  afterAll(async () => {
    await app.close();
  });

  it("enregistre l'appareil de l'admin", async () => {
    await api()
      .post('/notifications/devices')
      .set(as('A'))
      .send({ token: deviceA, platform: 'android' })
      .expect(204);
    await api()
      .post('/notifications/devices')
      .set(as('A'))
      .send({ token: 'court', platform: 'android' })
      .expect(400);
  });

  it("prévient l'admin des demandes d'adhésion, sur le centre et en push", async () => {
    const tontine = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: 'Famille notifs',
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
    const a = await inbox('A');
    expect(a.items.filter((n) => n.type === 'JOIN_REQUESTED')).toHaveLength(2);
    // Le nouveau membre est prévenu que sa demande est acceptée.
    const b = await inbox('B');
    expect(b.items.filter((n) => n.type === 'JOIN_ACCEPTED')).toHaveLength(1);
    expect(a.unread).toBe(2);
    expect(pushesTo(deviceA)).toHaveLength(2);
    expect(pushesTo(deviceA)[0].message.data.tontine_id).toBe(tontineId);
  });

  it('annonce le démarrage : le bénéficiaire reçoit un message à part', async () => {
    const cycle = await api()
      .post(`/tontines/${tontineId}/start`)
      .set(as('A'))
      .expect(201);
    cycleId = cycle.body.id;
    dueAt = new Date(cycle.body.due_at);
    graceUntil = new Date(cycle.body.grace_until);
    expect(cycle.body.beneficiary_id).toBe(people.B.id);

    const b = (await inbox('B')).items[0];
    expect(b.type).toBe('TONTINE_STARTED');
    expect(b.body).toMatch(/^C'est votre tour/);
    const c = (await inbox('C')).items[0];
    expect(c.body).toContain('Bruno Notif reçoit la cagnotte');
    expect(c.data.cycle_id).toBe(cycleId);
  });

  it("rappels : une seule fois, à 9 h locale, pour ceux qui n'ont pas déclaré", async () => {
    const dueDay12h = new Date(dueAt.getTime() - 6 * 3600_000); // 12 h à Paris
    // D'autres tontines de test existent en base : on vérifie les boîtes de
    // réception plutôt que le nombre total d'envois.
    await reminders.run(new Date(dueAt.getTime() - 10 * 3600_000)); // 8 h
    expect(await types('C')).not.toContain('REMINDER');
    await reminders.run(dueDay12h);
    await reminders.run(dueDay12h); // traitement horaire suivant : pas de doublon
    expect((await types('A')).filter((t) => t === 'REMINDER')).toHaveLength(1);
    expect((await types('C')).filter((t) => t === 'REMINDER')).toHaveLength(1);
    expect(await types('B')).not.toContain('REMINDER');
    const reminder = (await inbox('C')).items.find(
      (n) => n.type === 'REMINDER',
    )!;
    expect(reminder.title).toBe("Versement aujourd'hui · Famille notifs");
    expect(reminder.body).toMatch(/^Versez 40,00 € à Bruno Notif avant le /);
  });

  it("valideur prévenu ; l'admin coupe le push d'activité", async () => {
    await api()
      .patch('/notifications/settings')
      .set(as('A'))
      .send({ push_activity: false })
      .expect(200, { push_reminders: true, push_activity: false });
    const before = pushesTo(deviceA).length;

    const decl = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    const toReview = (await inbox('A')).items.find(
      (n) => n.type === 'DECLARATION_TO_REVIEW',
    )!;
    expect(toReview.body).toContain('Chloé Notif a déclaré 40,00 €');
    expect(toReview.data.declaration_id).toBe(decl.body.id);
    expect(pushesTo(deviceA)).toHaveLength(before); // centre seulement

    await api()
      .post(`/declarations/${decl.body.id}/validate`)
      .set(as('A'))
      .expect(200);
    expect(await types('C')).toContain('DECLARATION_VALIDATED');
  });

  it("le versement de l'admin est signalé au bénéficiaire, qui est prévenu quand tout est validé", async () => {
    const decl = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('A'))
      .send({ method: 'CASH', paid_on: today() })
      .expect(201);
    expect(await types('B')).toContain('DECLARATION_TO_REVIEW');
    await api()
      .post(`/declarations/${decl.body.id}/validate`)
      .set(as('B'))
      .expect(200);
    const all = (await inbox('B')).items.find(
      (n) => n.type === 'ALL_VALIDATED',
    )!;
    expect(all.body).toContain('80,00 €');
  });

  it('les messages préviennent les autres participants', async () => {
    const board = await api()
      .get(`/cycles/${cycleId}/board`)
      .set(as('C'))
      .expect(200);
    const declC = board.body.contributors.find(
      (c: { user_id: string }) => c.user_id === people.C.id,
    ).declaration.id;
    await api()
      .post(`/declarations/${declC}/comments`)
      .set(as('C'))
      .send({ body: 'Envoyé par Mobile Money' })
      .expect(201);
    expect(await types('A')).toContain('NEW_COMMENT');
    expect(await types('B')).toContain('NEW_COMMENT');
    expect(await types('C')).not.toContain('NEW_COMMENT');
  });

  it('réception puis clôture : nouveau tour annoncé à tous', async () => {
    await api()
      .post(`/cycles/${cycleId}/confirm-receipt`)
      .set(as('B'))
      .expect(200);
    expect(await types('A')).toContain('RECEIPT_CONFIRMED');
    await api().post(`/cycles/${cycleId}/close`).set(as('A')).expect(200);
    const c = (await inbox('C')).items[0];
    expect(c.type).toBe('CYCLE_STARTED');
    expect(c.body).toMatch(/^C'est votre tour/);
    expect((await inbox('B')).items[0].body).toContain('Chloé Notif reçoit');
  });

  it("retard : les membres sans déclaration et l'admin sont prévenus, pas le bénéficiaire", async () => {
    // Le lendemain de la fin du délai de grâce, à midi : le nouveau tour
    // (celui de C) n'a encore aucune déclaration.
    await reminders.run(new Date(graceUntil.getTime() + 18 * 3600_000));
    const lateB = (await inbox('B')).items.filter((n) => n.type === 'LATE');
    expect(lateB).toHaveLength(1);
    expect(lateB[0].body).toContain(
      'Le délai de grâce est passé. Versez 40,00 € à Chloé Notif',
    );
    expect(await types('C')).not.toContain('LATE');
    const lateA = (await inbox('A')).items.filter((n) => n.type === 'LATE');
    expect(lateA.map((n) => n.title).sort()).toEqual([
      'Versement en retard · Famille notifs',
      'Versements en retard · Famille notifs',
    ]);
  });

  it('lecture : une notification, puis toutes', async () => {
    const { items, unread } = await inbox('C');
    expect(unread).toBeGreaterThan(1);
    const res = await api()
      .post(`/notifications/${items[0].id}/read`)
      .set(as('C'))
      .expect(200);
    expect(res.body.unread).toBe(unread - 1);
    await api()
      .post(`/notifications/${items[0].id}/read`)
      .set(as('A'))
      .expect(404); // pas la sienne
    await api().post('/notifications/read-all').set(as('C')).expect(200);
    const count = await api()
      .get('/notifications/unread-count')
      .set(as('C'))
      .expect(200);
    expect(count.body.unread).toBe(0);
  });

  it("déconnexion : l'appareil ne reçoit plus rien", async () => {
    await api()
      .patch('/notifications/settings')
      .set(as('A'))
      .send({ push_activity: true })
      .expect(200);
    await api()
      .post('/notifications/devices/unregister')
      .set(as('A'))
      .send({ token: deviceA })
      .expect(204);
    const before = pushesTo(deviceA).length;
    const tontine = await api()
      .post('/tontines')
      .set(as('A'))
      .send({
        name: 'Autre',
        amount_per_member: 10,
        currency: 'EUR',
        frequency: 'WEEKLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    await api()
      .post('/tontines/join')
      .set(as('B'))
      .send({ inviteCode: tontine.body.invite_code })
      .expect(201);
    expect(pushesTo(deviceA)).toHaveLength(before);
  });
});
