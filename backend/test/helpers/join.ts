import request from 'supertest';
import { App } from 'supertest/types';

type Auth = { Authorization: string };

/**
 * Entrée dans une tontine : demande avec le code, puis acceptation par
 * l'administrateur (un code ne fait plus entrer directement).
 */
export async function joinAndAccept(
  server: App,
  member: Auth,
  admin: Auth,
  inviteCode: string,
): Promise<void> {
  const res = await request(server)
    .post('/tontines/join')
    .set(member)
    .send({ inviteCode })
    .expect(201);
  if (res.body.status !== 'PENDING') {
    throw new Error(
      `Demande d'adhésion inattendue : ${JSON.stringify(res.body)}`,
    );
  }
  await request(server)
    .post(`/tontines/join-requests/${res.body.request_id}/accept`)
    .set(admin)
    .expect(200);
}
