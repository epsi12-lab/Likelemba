import { randomBytes } from 'crypto';
import { decryptSecret, encryptSecret } from './secret-box';

describe('secret-box', () => {
  const key = randomBytes(32);

  it('déchiffre ce qu’il a chiffré', () => {
    const payload = encryptSecret(key, 'JBSWY3DPEHPK3PXP');
    expect(decryptSecret(key, payload)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('refuse une étiquette d’authentification tronquée', () => {
    const [version, iv, tag, data] = encryptSecret(key, 'secret').split(':');
    const shortTag = Buffer.from(tag, 'base64')
      .subarray(0, 4)
      .toString('base64');
    expect(() =>
      decryptSecret(key, [version, iv, shortTag, data].join(':')),
    ).toThrow('Secret chiffré illisible');
  });

  it('refuse un contenu modifié', () => {
    const [version, iv, tag, data] = encryptSecret(key, 'secret').split(':');
    const bytes = Buffer.from(data, 'base64');
    bytes[0] ^= 1;
    expect(() =>
      decryptSecret(
        key,
        [version, iv, tag, bytes.toString('base64')].join(':'),
      ),
    ).toThrow();
  });
});
