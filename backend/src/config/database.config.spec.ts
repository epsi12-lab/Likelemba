import { buildDatabaseOptions, buildSslOptions } from './database.config';

describe('database.config', () => {
  it('vérifie le certificat quand un CA est fourni', () => {
    const ssl = buildSslOptions({
      DATABASE_SSL_CA:
        '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----',
    });
    expect(ssl).toEqual({
      ca: '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----',
      rejectUnauthorized: true,
    });
  });

  it('refuse une connexion TLS sans certificat en production', () => {
    expect(() => buildSslOptions({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_SSL_CA manquant/,
    );
    expect(() => buildSslOptions({ DATABASE_SSL: 'true' })).toThrow(
      /DATABASE_SSL_CA manquant/,
    );
  });

  it("n'active pas TLS en local", () => {
    expect(buildSslOptions({ NODE_ENV: 'development' })).toBe(false);
  });

  it('applique les migrations et coupe synchronize en production', () => {
    const options = buildDatabaseOptions({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://u:p@h:5432/db',
      DATABASE_SSL_CA:
        '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----',
    });
    expect(options.synchronize).toBe(false);
    expect(options.migrationsRun).toBe(true);
  });

  it('permet de couper synchronize en développement', () => {
    const options = buildDatabaseOptions({
      NODE_ENV: 'development',
      DB_SYNCHRONIZE: 'false',
    });
    expect(options.synchronize).toBe(false);
  });
});
