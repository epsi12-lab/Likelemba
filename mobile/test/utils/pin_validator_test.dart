import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/pin_validator.dart';

void main() {
  group('validateNewPin', () {
    test('accepte un PIN de 6 chiffres non trivial', () {
      expect(validateNewPin('482915'), isNull);
    });

    test('refuse un PIN de 4 chiffres', () {
      expect(validateNewPin('4829'), isNotNull);
    });

    test('refuse les lettres', () {
      expect(validateNewPin('48a915'), isNotNull);
    });

    for (final pin in ['000000', '111111', '123456', '654321']) {
      test('refuse le PIN trivial $pin', () {
        expect(validateNewPin(pin), isNotNull);
      });
    }
  });

  group('validateOtp', () {
    test('accepte 6 chiffres', () => expect(validateOtp('039271'), isNull));
    test('refuse 5 chiffres', () => expect(validateOtp('03927'), isNotNull));
  });
}
