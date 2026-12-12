import {
  base32Decode,
  base32Encode,
  totpCode,
  totpStep,
  verifyTotp,
} from './totp';
import { decryptSecret, encryptSecret } from './secret-box';
import { randomBytes } from 'crypto';

describe('TOTP (RFC 6238)', () => {
  // Secret de test de la RFC : "12345678901234567890" en ASCII.
  const secret = base32Encode(Buffer.from('12345678901234567890'));

  it('base32 aller-retour', () => {
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  });

  it('vecteurs de la RFC (6 derniers chiffres)', () => {
    expect(totpCode(secret, totpStep(59_000), 8)).toBe('94287082');
    expect(totpCode(secret, totpStep(1_111_111_109_000), 8)).toBe('07081804');
    expect(totpCode(secret, totpStep(59_000))).toBe('287082');
  });

  it('accepte ±1 pas, refuse un code rejoué ou faux', () => {
    const now = 1_700_000_000_000;
    const step = totpStep(now);
    const code = totpCode(secret, step);
    expect(verifyTotp(secret, code, 0, now)).toBe(step);
    expect(verifyTotp(secret, totpCode(secret, step - 1), 0, now)).toBe(
      step - 1,
    );
    expect(verifyTotp(secret, code, step, now)).toBeNull();
    expect(verifyTotp(secret, '000000', 0, now)).toBeNull();
    expect(verifyTotp(secret, 'abc', 0, now)).toBeNull();
  });
});

describe('Chiffrement des secrets', () => {
  it('chiffre et déchiffre, détecte une altération', () => {
    const key = randomBytes(32);
    const box = encryptSecret(key, 'JBSWY3DPEHPK3PXP');
    expect(box).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptSecret(key, box)).toBe('JBSWY3DPEHPK3PXP');
    const parts = box.split(':');
    parts[3] = Buffer.from('autre').toString('base64');
    expect(() => decryptSecret(key, parts.join(':'))).toThrow();
  });
});
