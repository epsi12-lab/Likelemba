import { Frequency } from '../../common/entities/tontine.entity';
import { computeSchedule, localDate } from './schedule';

describe('computeSchedule', () => {
  it('fixe l’échéance à 18 h heure de Kinshasa', () => {
    const s = computeSchedule(
      new Date('2026-12-11T09:00:00Z'),
      Frequency.WEEKLY,
      'Africa/Kinshasa',
      3,
    );
    expect(s.end_date).toBe('2026-12-18');
    // Kinshasa = UTC+1 : 18 h locale = 17 h UTC
    expect(s.due_at.toISOString()).toBe('2026-12-18T17:00:00.000Z');
    expect(s.grace_until.toISOString()).toBe('2026-12-21T17:00:00.000Z');
  });

  it('suit le passage à l’heure d’été à Paris', () => {
    const s = computeSchedule(
      new Date('2027-03-21T10:00:00Z'),
      Frequency.WEEKLY,
      'Europe/Paris',
      0,
    );
    // Passage à l'heure d'été le 28 mars 2027 (UTC+2) : 18 h locale = 16 h UTC,
    // alors que le tour a commencé en heure d'hiver (UTC+1).
    expect(s.due_at.toISOString()).toBe('2027-03-28T16:00:00.000Z');
    expect(s.grace_until).toEqual(s.due_at);
  });

  it('gère les fins de mois pour une fréquence mensuelle', () => {
    const s = computeSchedule(
      new Date('2027-01-31T08:00:00Z'),
      Frequency.MONTHLY,
      'Europe/Paris',
      3,
    );
    expect(s.end_date).toBe('2027-02-28');
  });

  it('prend la date locale du fuseau et non celle du serveur', () => {
    // 23 h 30 UTC le 11 = déjà le 12 à Lubumbashi (UTC+2)
    expect(
      localDate(new Date('2026-12-11T23:30:00Z'), 'Africa/Lubumbashi'),
    ).toBe('2026-12-12');
  });

  it('refuse un fuseau inconnu', () => {
    expect(() =>
      computeSchedule(new Date(), Frequency.DAILY, 'Mars/Olympus', 0),
    ).toThrow(RangeError);
  });
});
