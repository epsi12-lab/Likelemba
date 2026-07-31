/// Formate un montant avec une convention unique dans toute l'app : préfixe
/// "$" pour l'USD, suffixe " CDF" pour le franc congolais, toujours à 2
/// décimales. Accepte un montant brut (num, ou string décimale renvoyée par
/// Postgres via le backend) pour éviter de reparser à chaque appel.
String formatMoney(dynamic amount, String? currency) {
  final value = amount is num ? amount.toDouble() : (double.tryParse(amount?.toString() ?? '') ?? 0.0);
  final formatted = value.toStringAsFixed(2);
  return currency == 'CDF' ? '$formatted CDF' : '\$$formatted';
}

/// Variante avec signe +/- explicite (historique de transactions : crédit vs
/// débit), indépendant du signe mathématique du montant stocké (toujours
/// positif en base).
String formatSignedMoney(dynamic amount, String? currency, {required bool isCredit}) {
  return '${isCredit ? '+' : '-'}${formatMoney(amount, currency)}';
}
