import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/currency.dart';

/// Les espaces insécables du format français deviennent des espaces simples
/// pour comparer lisiblement.
String plain(String s) => s.replaceAll(RegExp('[  ]'), ' ');

void main() {
  test('euro avec virgule décimale et séparateur de milliers', () {
    expect(plain(formatMoney(1250.5, 'EUR')), '1 250,50 €');
  });

  test('dollar accepte la chaîne renvoyée par l’API', () {
    expect(plain(formatMoney('50.25', 'USD')), r'50,25 $');
  });

  test('franc congolais sans centimes', () {
    expect(plain(formatMoney(25000, 'CDF')), '25 000 FC');
  });

  test('montant illisible affiché comme zéro', () {
    expect(plain(formatMoney('abc', 'EUR')), '0,00 €');
  });

  test('signe explicite', () {
    expect(plain(formatSignedMoney(10, 'EUR', isCredit: false)), '-10,00 €');
  });
}
