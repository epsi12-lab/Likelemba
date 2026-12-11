import { fromMinor, toMinor } from './money';

describe('money', () => {
  it.each([
    [50, 5000],
    [50.25, 5025],
    [0.1 + 0.2, 30], // 0.30000000000000004 en flottant
    [25000, 2500000],
  ])('toMinor(%p) = %p', (major, minor) => expect(toMinor(major)).toBe(minor));

  it.each([
    [5000, '50.00'],
    [5025, '50.25'],
    [5, '0.05'],
    [-150, '-1.50'],
  ])('fromMinor(%p) = %p', (minor, text) =>
    expect(fromMinor(minor)).toBe(text),
  );

  it('refuse un montant hors des entiers sûrs', () => {
    expect(() => toMinor(Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });
});
