import { localDateTime, money, nameOf } from './texts';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('textes des notifications', () => {
  it('montants à la française', () => {
    expect(plain(money('1250.5', 'EUR'))).toBe('1 250,50 €');
    expect(plain(money(25000, 'CDF'))).toBe('25 000 FC');
    expect(plain(money('50.00', 'USD'))).toBe('50,00 $');
  });

  it('date dans le fuseau de la tontine', () => {
    const due = new Date('2027-03-28T16:00:00Z');
    expect(localDateTime(due, 'Europe/Paris')).toBe('28 mars à 18h00');
    expect(localDateTime(due, 'Africa/Kinshasa')).toBe('28 mars à 17h00');
  });

  it('nom par défaut', () => {
    expect(nameOf(null)).toBe('Un membre');
    expect(nameOf({ full_name: ' Chloé ' })).toBe('Chloé');
  });
});
