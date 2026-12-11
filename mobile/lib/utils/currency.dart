import 'package:intl/intl.dart';

/// Devises proposées à la création d'une tontine, dans l'ordre d'affichage.
const supportedCurrencies = ['EUR', 'USD', 'CDF'];

const _symbols = {'EUR': '€', 'USD': r'$', 'CDF': 'FC'};

const _labels = {'EUR': 'Euro (€)', 'USD': r'Dollar US ($)', 'CDF': 'Franc congolais (FC)'};

String currencySymbol(String? currency) => _symbols[currency] ?? currency ?? '';

String currencyLabel(String currency) => _labels[currency] ?? currency;

/// Le franc congolais s'affiche sans centimes, les autres devises avec 2.
int currencyDecimals(String? currency) => currency == 'CDF' ? 0 : 2;

/// Formate un montant selon l'usage français, avec une convention unique dans
/// toute l'app : « 1 250,50 € », « 50,00 $ », « 25 000 FC ». Accepte un nombre
/// ou la chaîne décimale renvoyée par l'API (`amount_per_member`).
String formatMoney(dynamic amount, String? currency) {
  final value = amount is num ? amount.toDouble() : (double.tryParse(amount?.toString() ?? '') ?? 0.0);
  final code = currency ?? 'USD';
  return NumberFormat.currency(
    locale: 'fr_FR',
    name: code,
    symbol: currencySymbol(code),
    decimalDigits: currencyDecimals(code),
  ).format(value);
}

/// Variante avec signe +/- explicite (historique de transactions : crédit vs
/// débit), indépendant du signe mathématique du montant stocké (toujours
/// positif en base).
String formatSignedMoney(dynamic amount, String? currency, {required bool isCredit}) {
  return '${isCredit ? '+' : '-'}${formatMoney(amount, currency)}';
}
