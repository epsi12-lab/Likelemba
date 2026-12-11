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
 * Étape 3c : preuves et photos de profil. Les tests tournent sans Supabase :
 * le stockage en mémoire permet de vérifier les fichiers réellement écrits.
 */
describe('Preuves et photos de profil (e2e)', () => {
  let app: INestApplication<App>;
  let storage: MemoryFileStorage;
  const people = {
    A: { phone: '+33612000001', name: 'Admin Preuves', token: '', id: '' },
    B: {
      phone: '+33612000002',
      name: 'Bénéficiaire Preuves',
      token: '',
      id: '',
    },
    C: { phone: '+33612000003', name: 'Cotisant Preuves', token: '', id: '' },
    X: {
      phone: '+33612000009',
      name: 'Personne Extérieure',
      token: '',
      id: '',
    },
  };
  let cycleId: string;
  let declarationId: string;
  let photo: Buffer;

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
    storage = app.get<MemoryFileStorage>(FILE_STORAGE);
    expect(storage).toBeInstanceOf(MemoryFileStorage);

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
        name: 'Famille preuves',
        amount_per_member: 25,
        currency: 'EUR',
        frequency: 'MONTHLY',
        selection_method: 'FIXED',
        timezone: 'Europe/Paris',
      })
      .expect(201);
    for (const who of ['B', 'C'] as const) {
      await joinAndAccept(
        app.getHttpServer(),
        as(who),
        as('A'),
        tontine.body.invite_code,
      );
    }
    const cycle = await api()
      .post(`/tontines/${tontine.body.id}/start`)
      .set(as('A'))
      .expect(201);
    cycleId = cycle.body.id;

    const declaration = await api()
      .post(`/cycles/${cycleId}/declarations`)
      .set(as('C'))
      .send({ method: 'MOBILE_MONEY', paid_on: today() })
      .expect(201);
    declarationId = declaration.body.id;

    photo = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: '#2a6' },
    })
      .jpeg()
      .withExif({ IFD0: { Make: 'TelephoneTest' } })
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('preuves', () => {
    it("l'auteur joint une photo : stockée en WebP sans métadonnées", async () => {
      const res = await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .attach('file', photo, {
          filename: 'capture.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
      expect(res.body.width).toBe(1600);
      expect(res.body.height).toBe(800);
      expect(res.body.url).toMatch(/^memory:\/\/preuves\/tontines\//);
      expect(res.body.storage_path).toBeUndefined();

      const [path, file] = [...storage.files.entries()].find(([k]) =>
        k.startsWith('preuves/'),
      )!;
      expect(path).toMatch(new RegExp(`/${declarationId}/[0-9a-f-]+\\.webp$`));
      expect(file.contentType).toBe('image/webp');
      const meta = await sharp(file.data).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();
    });

    it('refuse un faux fichier image, un envoi sans fichier et un autre membre', async () => {
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .attach('file', Buffer.from('MZ fichier exécutable'), {
          filename: 'preuve.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .expect(400);
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('A'))
        .attach('file', photo, 'capture.jpg')
        .expect(403);
    });

    it('refuse un fichier de plus de 8 Mo', async () => {
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .attach('file', Buffer.alloc(8 * 1024 * 1024 + 1), 'enorme.jpg')
        .expect(413);
    });

    it('limite à 3 preuves par déclaration', async () => {
      for (let i = 0; i < 2; i++) {
        await api()
          .post(`/declarations/${declarationId}/proofs`)
          .set(as('C'))
          .attach('file', photo, 'capture.jpg')
          .expect(201);
      }
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .attach('file', photo, 'capture.jpg')
        .expect(400);
    });

    it('les membres voient les preuves par liens temporaires, pas les autres', async () => {
      const list = await api()
        .get(`/declarations/${declarationId}/proofs`)
        .set(as('A'))
        .expect(200);
      expect(list.body).toHaveLength(3);
      expect(list.body[0].expires_in).toBe(600);
      await api()
        .get(`/declarations/${declarationId}/proofs`)
        .set(as('X'))
        .expect(403);

      const board = await api()
        .get(`/cycles/${cycleId}/board`)
        .set(as('A'))
        .expect(200);
      const c = board.body.contributors.find(
        (x: { user_id: string }) => x.user_id === people.C.id,
      );
      expect(c.declaration.proof_count).toBe(3);
    });

    it("l'auteur retire une preuve, le fichier disparaît du stockage", async () => {
      const before = storage.files.size;
      const list = await api()
        .get(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .expect(200);
      await api()
        .delete(`/declarations/${declarationId}/proofs/${list.body[0].id}`)
        .set(as('C'))
        .expect(204);
      expect(storage.files.size).toBe(before - 1);
    });

    it('une déclaration validée ne change plus de preuves', async () => {
      await api()
        .post(`/declarations/${declarationId}/validate`)
        .set(as('A'))
        .expect(200);
      await api()
        .post(`/declarations/${declarationId}/proofs`)
        .set(as('C'))
        .attach('file', photo, 'capture.jpg')
        .expect(400);
    });
  });

  describe('photo de profil', () => {
    it("l'API n'accepte plus un lien libre", async () => {
      await api()
        .patch('/users/me')
        .set(as('B'))
        .send({ profile_photo_url: 'https://pisteur.example/pixel.png' })
        .expect(400);
    });

    it('une nouvelle photo remplace et supprime la précédente', async () => {
      const first = await api()
        .put('/users/me/avatar')
        .set(as('B'))
        .attach('file', photo, 'moi.jpg')
        .expect(200);
      expect(first.body.avatar_key).toMatch(/^[0-9a-f-]{36}$/);

      const second = await api()
        .put('/users/me/avatar')
        .set(as('B'))
        .attach('file', photo, 'moi.jpg')
        .expect(200);
      expect(second.body.avatar_key).not.toBe(first.body.avatar_key);

      const avatars = [...storage.files.keys()].filter((k) =>
        k.startsWith(`avatars/users/${people.B.id}/`),
      );
      expect(avatars).toEqual([
        `avatars/users/${people.B.id}/${second.body.avatar_key}.webp`,
      ]);
    });

    it('visible par soi-même et par les membres des mêmes tontines seulement', async () => {
      const own = await api()
        .get(`/users/${people.B.id}/avatar`)
        .set(as('B'))
        .expect(200);
      expect(own.headers['content-type']).toBe('image/webp');
      expect(own.headers['cache-control']).toBe('private, max-age=86400');
      const meta = await sharp(own.body as Buffer).metadata();
      expect([meta.width, meta.height]).toEqual([512, 512]);

      await api().get(`/users/${people.B.id}/avatar`).set(as('C')).expect(200);
      // Personne extérieure : même réponse que pour une photo inexistante.
      await api().get(`/users/${people.B.id}/avatar`).set(as('X')).expect(404);
      await api().get(`/users/${people.A.id}/avatar`).set(as('B')).expect(404);
    });

    it('la suppression efface la photo', async () => {
      const res = await api()
        .delete('/users/me/avatar')
        .set(as('B'))
        .expect(200);
      expect(res.body.avatar_key).toBeNull();
      await api().get(`/users/${people.B.id}/avatar`).set(as('C')).expect(404);
      expect(
        [...storage.files.keys()].some((k) =>
          k.startsWith(`avatars/users/${people.B.id}/`),
        ),
      ).toBe(false);
    });
  });
});
