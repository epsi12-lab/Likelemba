const _months = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];

/// « 28 déc. 2026 », sans dépendre des données de langue d'intl.
String formatDayMonthYear(DateTime date) => '${date.day} ${_months[date.month - 1]} ${date.year}';

/// « 28 déc. à 18:00 », dans le fuseau de l'appareil.
String formatDayTime(DateTime date) {
  final local = date.toLocal();
  final hh = local.hour.toString().padLeft(2, '0');
  final mm = local.minute.toString().padLeft(2, '0');
  return '${local.day} ${_months[local.month - 1]} à $hh:$mm';
}

/// Date ISO AAAA-MM-JJ envoyée à l'API.
String isoDate(DateTime date) =>
    '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';

/// Lit une date AAAA-MM-JJ (ou un horodatage) renvoyée par l'API.
DateTime? parseApiDate(dynamic value) => value == null ? null : DateTime.tryParse(value.toString());

/// « il y a 5 min », « hier », « 28 déc. 2026 » pour le fil d'activité.
String formatRelative(DateTime date, {DateTime? now}) {
  final reference = now ?? DateTime.now();
  final diff = reference.difference(date);
  if (diff.inMinutes < 1) return 'à l’instant';
  if (diff.inMinutes < 60) return 'il y a ${diff.inMinutes} min';
  if (diff.inHours < 24) return 'il y a ${diff.inHours} h';
  if (diff.inDays == 1) return 'hier';
  if (diff.inDays < 7) return 'il y a ${diff.inDays} jours';
  return formatDayMonthYear(date.toLocal());
}

const _weekdays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/// Échéance lisible d'un coup d'œil : « aujourd'hui », « demain », « jeudi »,
/// puis « 15 janv. » au-delà d'une semaine. Comparé en jours calendaires
/// sur l'heure de l'appareil.
String formatDeadline(DateTime due, {DateTime? now}) {
  final local = due.toLocal();
  final ref = (now ?? DateTime.now()).toLocal();
  final days = DateTime(local.year, local.month, local.day)
      .difference(DateTime(ref.year, ref.month, ref.day))
      .inDays;
  if (days < 0) return 'le ${local.day} ${_months[local.month - 1]}';
  if (days == 0) return 'aujourd’hui';
  if (days == 1) return 'demain';
  if (days < 7) return _weekdays[local.weekday - 1];
  return 'le ${local.day} ${_months[local.month - 1]}';
}
