import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { OtpPurpose, User } from '../../common/entities/user.entity';
import { INotificationProvider } from '../../common/interfaces/notification-provider.interface';
import { AuthConfig } from './auth.config';
import { AuthService } from './auth.service';
import { isWeakPin } from './pin-policy';

/** Dépôt en mémoire : suffisant pour tester les règles de l'AuthService. */
class InMemoryUsers {
  rows: User[] = [];
  create = (data: Partial<User> = {}) =>
    Object.assign(new User(), { token_version: 0, otp_attempts: 0, ...data });
  save = (u: User) => {
    if (!u.id) {
      u.id = `user-${this.rows.length + 1}`;
      this.rows.push(u);
    }
    return Promise.resolve(u);
  };
  findOne = ({ where }: { where: Partial<User> }) =>
    Promise.resolve(
      this.rows.find((u) =>
        Object.entries(where).every(
          ([k, v]) => u[k as keyof User] === (v as unknown),
        ),
      ) ?? null,
    );
}

function makeService(mode: 'required' | 'disabled' = 'required') {
  const users = new InMemoryUsers();
  const sent: { phone: string; code: string; purpose: OtpPurpose }[] = [];
  const notifier: INotificationProvider = {
    deliversMessages: true,
    sendOtp: (phone, code, purpose) => {
      sent.push({ phone, code, purpose });
      return Promise.resolve();
    },
  };
  const config = Object.assign(Object.create(AuthConfig.prototype), {
    phoneVerification: mode,
    otpTtlMinutes: 10,
    otpMaxAttempts: 5,
    otpResendCooldownSeconds: 60,
    pinLockSteps: [
      { failures: 3, minutes: 15 },
      { failures: 6, minutes: 60 },
      { failures: 9, minutes: 1440 },
    ],
  }) as AuthConfig;
  const jwt = new JwtService({ secret: 'test-secret' });
  const service = new AuthService(users as any, jwt, config, notifier);
  return { service, users, sent, jwt };
}

const PHONE = '+243810000001';
const PIN = '482915';

async function registeredUser(
  mode: 'required' | 'disabled' = 'required',
): Promise<ReturnType<typeof makeService>> {
  const ctx = makeService(mode);
  await ctx.service.register({
    phone_number: PHONE,
    full_name: 'Awa Test',
    pin: PIN,
  });
  if (mode === 'required') {
    await ctx.service.verifyPhone({
      phone_number: PHONE,
      otp: ctx.sent.at(-1)!.code,
    });
  }
  return ctx;
}

describe('pin-policy', () => {
  it.each(['000000', '111111', '123456', '654321', '345678'])(
    'refuse le PIN trivial %s',
    (pin) => expect(isWeakPin(pin)).toBe(true),
  );
  it.each(['482915', '120394', '908172'])('accepte %s', (pin) =>
    expect(isWeakPin(pin)).toBe(false),
  );
});

describe('AuthService', () => {
  describe('inscription avec vérification obligatoire', () => {
    it('envoie un code et ne donne pas de jeton avant la vérification', async () => {
      const { service, sent } = makeService('required');
      const result = await service.register({
        phone_number: PHONE,
        full_name: 'Awa Test',
        pin: PIN,
      });
      expect(result.verification_required).toBe(true);
      expect(result.access_token).toBeUndefined();
      expect(sent).toHaveLength(1);
      expect(sent[0].purpose).toBe(OtpPurpose.VERIFY_PHONE);
    });

    it('donne un jeton après le bon code et marque le numéro vérifié', async () => {
      const { service, sent, users } = makeService('required');
      await service.register({ phone_number: PHONE, full_name: 'A', pin: PIN });
      const result = await service.verifyPhone({
        phone_number: PHONE,
        otp: sent[0].code,
      });
      expect(result.access_token).toBeDefined();
      expect(users.rows[0].phone_verified_at).toBeInstanceOf(Date);
      expect(users.rows[0].otp_hash).toBeNull();
    });

    it('refuse la connexion tant que le numéro n’est pas vérifié', async () => {
      const { service } = makeService('required');
      await service.register({ phone_number: PHONE, full_name: 'A', pin: PIN });
      await expect(
        service.login({ phone_number: PHONE, pin: PIN }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('laisse le vrai titulaire reprendre un numéro jamais vérifié', async () => {
      const { service, users } = makeService('required');
      await service.register({
        phone_number: PHONE,
        full_name: 'Usurpateur',
        pin: PIN,
      });
      await service.register({
        phone_number: PHONE,
        full_name: 'Titulaire',
        pin: '907153',
      });
      expect(users.rows).toHaveLength(1);
      expect(users.rows[0].full_name).toBe('Titulaire');
    });

    it('refuse un second compte sur un numéro vérifié', async () => {
      const { service } = await registeredUser('required');
      await expect(
        service.register({
          phone_number: PHONE,
          full_name: 'B',
          pin: '907153',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('inscription sans vérification (aucun prestataire SMS)', () => {
    it('donne un jeton tout de suite mais signale le numéro non vérifié', async () => {
      const { service, sent } = makeService('disabled');
      const result = await service.register({
        phone_number: PHONE,
        full_name: 'A',
        pin: PIN,
      });
      expect(result.access_token).toBeDefined();
      expect(result.user?.phone_verified).toBe(false);
      expect(sent).toHaveLength(0);
    });
  });

  describe('règles du PIN', () => {
    it('refuse un PIN à 4 chiffres à l’inscription', async () => {
      const { service } = makeService();
      await expect(
        service.register({ phone_number: PHONE, full_name: 'A', pin: '4829' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuse un PIN trivial', async () => {
      const { service } = makeService();
      await expect(
        service.register({
          phone_number: PHONE,
          full_name: 'A',
          pin: '123456',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('accepte un ancien PIN à 4 chiffres mais demande de le changer', async () => {
      const { service, users } = await registeredUser('disabled');
      users.rows[0].pin_hash = await bcrypt.hash('4829', 4);
      const result = await service.login({ phone_number: PHONE, pin: '4829' });
      expect(result.must_change_pin).toBe(true);
    });
  });

  describe('blocage progressif', () => {
    it('applique 15 min, 1 h puis 24 h', () => {
      const { service } = makeService();
      expect(service.lockMinutesFor(1)).toBe(0);
      expect(service.lockMinutesFor(3)).toBe(15);
      expect(service.lockMinutesFor(6)).toBe(60);
      expect(service.lockMinutesFor(9)).toBe(1440);
      expect(service.lockMinutesFor(12)).toBe(1440);
    });

    it('bloque après 3 échecs et ne remet pas le compteur à zéro', async () => {
      const { service, users } = await registeredUser('disabled');
      for (let i = 0; i < 3; i++) {
        await expect(
          service.login({ phone_number: PHONE, pin: '000001' }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
      }
      const user = users.rows[0];
      expect(user.pin_attempts).toBe(3);
      expect(user.lock_until!.getTime()).toBeGreaterThan(Date.now());
      // Même avec le bon PIN, le compte reste bloqué pendant la durée prévue.
      await expect(
        service.login({ phone_number: PHONE, pin: PIN }),
      ).rejects.toThrow(/Trop d'essais/);
    });

    it('remet le compteur à zéro après un PIN correct', async () => {
      const { service, users } = await registeredUser('disabled');
      await expect(
        service.login({ phone_number: PHONE, pin: '000001' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await service.login({ phone_number: PHONE, pin: PIN });
      expect(users.rows[0].pin_attempts).toBe(0);
    });

    it('donne le même message pour un numéro inconnu et un mauvais PIN', async () => {
      const { service } = await registeredUser('disabled');
      const unknown = service
        .login({ phone_number: '+243810000099', pin: PIN })
        .catch((e: Error) => e.message);
      const wrong = service
        .login({ phone_number: PHONE, pin: '000001' })
        .catch((e: Error) => e.message);
      expect(await unknown).toBe(await wrong);
    });
  });

  describe('codes à usage unique', () => {
    it('invalide le code après 5 essais ratés', async () => {
      const { service, sent } = await registeredUser('disabled');
      await service.requestResetPin(PHONE);
      const good = sent.at(-1)!.code;
      const bad = good === '000000' ? '000001' : '000000';
      for (let i = 0; i < 5; i++) {
        await expect(
          service.resetPin({
            phone_number: PHONE,
            otp: bad,
            new_pin: '907153',
          }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
      }
      await expect(
        service.resetPin({ phone_number: PHONE, otp: good, new_pin: '907153' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("n'accepte pas un code de vérification pour réinitialiser le PIN", async () => {
      const { service, sent } = makeService('required');
      await service.register({ phone_number: PHONE, full_name: 'A', pin: PIN });
      await expect(
        service.resetPin({
          phone_number: PHONE,
          otp: sent[0].code,
          new_pin: '907153',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('respecte un délai entre deux envois', async () => {
      const { service, sent } = await registeredUser('disabled');
      await service.requestResetPin(PHONE);
      await service.requestResetPin(PHONE);
      expect(
        sent.filter((s) => s.purpose === OtpPurpose.RESET_PIN),
      ).toHaveLength(1);
    });

    it('répond pareil pour un numéro inconnu', async () => {
      const { service, sent } = makeService();
      const result = await service.requestResetPin('+243810000099');
      expect(result.message).toMatch(/Si ce numéro est enregistré/);
      expect(sent).toHaveLength(0);
    });
  });

  describe('révocation des sessions', () => {
    it('change la version de jeton au changement de PIN', async () => {
      const { service, users, jwt } = await registeredUser('disabled');
      const before = users.rows[0].token_version;
      const result = await service.changePin(users.rows[0].id, {
        current_pin: PIN,
        new_pin: '907153',
      });
      expect(users.rows[0].token_version).toBe(before + 1);
      const payload = jwt.decode<{ tv: number }>(result.access_token!);
      expect(payload.tv).toBe(before + 1);
    });

    it('change la version de jeton à la réinitialisation et débloque le compte', async () => {
      const { service, users, sent } = await registeredUser('disabled');
      users.rows[0].lock_until = new Date(Date.now() + 60_000);
      users.rows[0].pin_attempts = 3;
      await service.requestResetPin(PHONE);
      await service.resetPin({
        phone_number: PHONE,
        otp: sent.at(-1)!.code,
        new_pin: '907153',
      });
      expect(users.rows[0].token_version).toBe(1);
      expect(users.rows[0].lock_until).toBeNull();
      expect(users.rows[0].pin_attempts).toBe(0);
    });
  });
});
