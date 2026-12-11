import 'currency.dart';

/// Délai de grâce maximal après l'échéance, identique à l'API.
const maxGraceDays = 3;

/// Cotisation maximale acceptée par l'API.
const maxContribution = 10000000;

class TimezoneOption {
  const TimezoneOption(this.id, this.label);

  /// Identifiant IANA envoyé à l'API.
  final String id;
  final String label;
}

/// Fuseaux proposés pour le pilote (famille en Europe, puis RDC).
const tontineTimezones = <TimezoneOption>[
  TimezoneOption('Europe/Paris', 'France (Paris)'),
  TimezoneOption('Europe/Brussels', 'Belgique (Bruxelles)'),
  TimezoneOption('Africa/Kinshasa', 'RDC ouest (Kinshasa)'),
  TimezoneOption('Africa/Lubumbashi', 'RDC est (Lubumbashi)'),
];

String timezoneLabel(String id) =>
    tontineTimezones.where((z) => z.id == id).map((z) => z.label).firstOrNull ?? id;

String graceDaysLabel(int days) => switch (days) {
      0 => 'Aucun',
      1 => '1 jour',
      _ => '$days jours',
    };

/// Lit un montant saisi, avec virgule ou point décimal et espaces éventuels.
double? parseContribution(String? text) {
  if (text == null) return null;
  final normalized = text.trim().replaceAll(RegExp(r'[\s  ]'), '').replaceAll(',', '.');
  if (!RegExp(r'^\d+(\.\d+)?$').hasMatch(normalized)) return null;
  return double.tryParse(normalized);
}

/// Message d'erreur, ou null si la cotisation est acceptable pour la devise.
String? validateContribution(String? text, String currency) {
  if (text == null || text.trim().isEmpty) return 'Veuillez entrer un montant';
  final amount = parseContribution(text);
  if (amount == null) return 'Montant invalide';
  final decimals = currencyDecimals(currency);
  final digits = text.replaceAll(',', '.').split('.');
  if (digits.length == 2 && digits[1].trim().length > decimals) {
    return decimals == 0 ? 'Pas de centimes pour cette devise' : 'Deux décimales au maximum';
  }
  if (amount < 1) return 'Le montant minimum est 1';
  if (amount > maxContribution) return 'Montant trop élevé';
  return null;
}

/// Fréquence d'une tontine en français (« Mensuelle »).
String frequencyLabel(String? value) => switch (value) {
      'DAILY' => 'Quotidienne',
      'WEEKLY' => 'Hebdomadaire',
      'MONTHLY' => 'Mensuelle',
      _ => value ?? '',
    };

/// Mode de désignation du bénéficiaire (« Ordre fixe »).
String selectionMethodLabel(String? value) => switch (value) {
      'FIXED' => 'Ordre fixe',
      'RANDOM' => 'Tirage au sort',
      _ => value ?? '',
    };

/// Fuseau proposé par défaut d'après l'indicatif du numéro de l'utilisateur
/// (l'administrateur reste libre d'en choisir un autre).
String defaultTimezoneFor(String? phoneNumber) {
  final phone = phoneNumber ?? '';
  if (phone.startsWith('+243')) return 'Africa/Kinshasa';
  if (phone.startsWith('+32')) return 'Europe/Brussels';
  return 'Europe/Paris';
}

/// Cagnotte d'un tour : la cotisation de chacun des autres membres.
double potFor(double contribution, int members) => members <= 1 ? 0 : contribution * (members - 1);
