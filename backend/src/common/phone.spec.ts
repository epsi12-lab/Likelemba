import { normalizePhone } from './phone';

describe('normalizePhone', () => {
  const env = process.env.SUPPORTED_PHONE_COUNTRIES;
  afterEach(() => {
    // Affecter undefined à process.env y écrirait la chaîne « undefined ».
    if (env === undefined) delete process.env.SUPPORTED_PHONE_COUNTRIES;
    else process.env.SUPPORTED_PHONE_COUNTRIES = env;
  });

  it.each([
    ['+243 81 234 5678', '+243812345678'],
    ['243812345678', '+243812345678'],
    ['+33 6 12 34 56 78', '+33612345678'],
    ['0033612345678', '+33612345678'],
    ['+32 470 12 34 56', '+32470123456'],
  ])('normalise %p en %p', (input, expected) =>
    expect(normalizePhone(input)).toBe(expected),
  );

  it('refuse un numéro invalide', () => {
    expect(normalizePhone('+2438')).toBeNull();
  });

  it('refuse un pays non pris en charge', () => {
    expect(normalizePhone('+1 415 555 2671')).toBeNull();
  });

  it('suit la liste de pays configurée', () => {
    process.env.SUPPORTED_PHONE_COUNTRIES = 'CD,FR,BE,US';
    expect(normalizePhone('+1 415 555 2671')).toBe('+14155552671');
  });
});
