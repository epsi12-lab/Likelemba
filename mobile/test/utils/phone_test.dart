import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/phone.dart';

void main() {
  final cd = phoneCountryByIso('CD');
  final fr = phoneCountryByIso('FR');
  final be = phoneCountryByIso('BE');

  group('validateNationalNumber', () {
    test('accepte des numéros valides, avec ou sans 0 initial', () {
      expect(validateNationalNumber(cd, '812345678'), isNull);
      expect(validateNationalNumber(cd, '0812 345 678'), isNull);
      expect(validateNationalNumber(fr, '06 12 34 56 78'), isNull);
      expect(validateNationalNumber(be, '0470 12 34 56'), isNull);
      expect(validateNationalNumber(be, '02 123 45 67'), isNull);
    });

    test('refuse un numéro vide, trop court ou avec des lettres', () {
      expect(validateNationalNumber(cd, ''), isNotNull);
      expect(validateNationalNumber(fr, '06 12 34'), isNotNull);
      expect(validateNationalNumber(fr, '06 12 AB 56 78'), isNotNull);
    });
  });

  test('composeE164 produit le format international', () {
    expect(composeE164(fr, '06 12 34 56 78'), '+33612345678');
    expect(composeE164(cd, '812-345-678'), '+243812345678');
  });

  test('splitE164 retrouve le pays et le numéro national', () {
    final parts = splitE164('+32470123456');
    expect(parts?.country.iso, 'BE');
    expect(parts?.national, '470123456');
    expect(splitE164('+14155552671'), isNull);
  });
}
