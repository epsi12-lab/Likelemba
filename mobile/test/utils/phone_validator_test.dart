import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/phone_validator.dart';

void main() {
  group('validateCongoPhone', () {
    test('accepte +243 suivi de 9 chiffres', () {
      expect(validateCongoPhone('+243812345678'), isNull);
    });

    test('accepte les espaces et tirets de saisie', () {
      expect(validateCongoPhone('+243 812-345-678'), isNull);
    });

    test('refuse un numéro vide', () {
      expect(validateCongoPhone(''), isNotNull);
    });

    test('refuse un numéro trop court', () {
      expect(validateCongoPhone('+24381234'), isNotNull);
    });
  });
}
