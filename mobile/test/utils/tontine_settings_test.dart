import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/tontine_settings.dart';

void main() {
  group('parseContribution', () {
    test('accepte virgule, point et espaces', () {
      expect(parseContribution('50,25'), 50.25);
      expect(parseContribution('1 250.5'), 1250.5);
    });

    test('refuse un texte non numérique ou négatif', () {
      expect(parseContribution('abc'), isNull);
      expect(parseContribution('-5'), isNull);
    });
  });

  group('validateContribution', () {
    test('accepte un montant correct', () {
      expect(validateContribution('50,25', 'EUR'), isNull);
      expect(validateContribution('25000', 'CDF'), isNull);
    });

    test('refuse trop de décimales', () {
      expect(validateContribution('10,555', 'EUR'), isNotNull);
      expect(validateContribution('100,5', 'CDF'), isNotNull);
    });

    test('refuse vide, zéro et dépassement', () {
      expect(validateContribution('', 'EUR'), isNotNull);
      expect(validateContribution('0', 'EUR'), isNotNull);
      expect(validateContribution('10000001', 'USD'), isNotNull);
    });
  });

  test('libellés', () {
    expect(graceDaysLabel(0), 'Aucun');
    expect(graceDaysLabel(3), '3 jours');
    expect(timezoneLabel('Africa/Kinshasa'), 'RDC ouest (Kinshasa)');
    expect(timezoneLabel('Asia/Tokyo'), 'Asia/Tokyo');
  });

  test('fréquence et ordre de passage en français', () {
    expect(frequencyLabel('DAILY'), 'Quotidienne');
    expect(frequencyLabel('WEEKLY'), 'Hebdomadaire');
    expect(frequencyLabel('MONTHLY'), 'Mensuelle');
    expect(frequencyLabel(null), '');
    expect(selectionMethodLabel('FIXED'), 'Ordre fixe');
    expect(selectionMethodLabel('RANDOM'), 'Tirage au sort');
  });

  test('fuseau proposé selon l’indicatif', () {
    expect(defaultTimezoneFor('+243812345678'), 'Africa/Kinshasa');
    expect(defaultTimezoneFor('+32470123456'), 'Europe/Brussels');
    expect(defaultTimezoneFor('+33612345678'), 'Europe/Paris');
    expect(defaultTimezoneFor(null), 'Europe/Paris');
  });

  test('cagnotte : cotisation des autres membres', () {
    expect(potFor(50, 5), 200);
    expect(potFor(50, 1), 0);
  });
}
