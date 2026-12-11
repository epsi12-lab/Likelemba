import { DateTime } from 'luxon';
import { reminderKind } from './reminders.service';

const at = (iso: string) => DateTime.fromISO(iso, { zone: 'Europe/Paris' });

describe('reminderKind', () => {
  const due = '2027-03-28';
  const graceEnd = '2027-03-31';

  it('J-3, J-1 et jour J à partir de 9 h locale', () => {
    expect(reminderKind(at('2027-03-25T09:00'), due, graceEnd)).toBe('J-3');
    expect(reminderKind(at('2027-03-27T15:00'), due, graceEnd)).toBe('J-1');
    expect(reminderKind(at('2027-03-28T09:30'), due, graceEnd)).toBe('J');
  });

  it('rien avant 9 h ni les autres jours', () => {
    expect(reminderKind(at('2027-03-28T08:59'), due, graceEnd)).toBeNull();
    expect(reminderKind(at('2027-03-26T12:00'), due, graceEnd)).toBeNull();
    expect(reminderKind(at('2027-03-30T12:00'), due, graceEnd)).toBeNull();
  });

  it('en retard le lendemain de la fin du délai de grâce', () => {
    expect(reminderKind(at('2027-03-31T12:00'), due, graceEnd)).toBeNull();
    expect(reminderKind(at('2027-04-01T09:00'), due, graceEnd)).toBe('LATE');
  });

  it('compte en jours calendaires malgré le changement d’heure', () => {
    // Passage à l'heure d'été le 28 mars 2027 en France.
    expect(reminderKind(at('2027-03-27T09:00'), due, graceEnd)).toBe('J-1');
  });
});
