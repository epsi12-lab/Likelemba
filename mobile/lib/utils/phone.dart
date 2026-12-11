/// Pays dont les numéros sont acceptés par l'API (`SUPPORTED_PHONE_COUNTRIES`
/// côté backend). L'app compose le numéro au format international E.164
/// (+ indicatif + numéro national sans le 0 initial) avant de l'envoyer ;
/// le serveur reste la référence et revalide.
class PhoneCountry {
  const PhoneCountry({
    required this.iso,
    required this.name,
    required this.dialCode,
    required this.flag,
    required this.nationalLengths,
    required this.example,
  });

  final String iso;
  final String name;
  final String dialCode;
  final String flag;

  /// Longueurs admises du numéro national, sans le 0 initial.
  final List<int> nationalLengths;
  final String example;
}

const supportedPhoneCountries = <PhoneCountry>[
  PhoneCountry(iso: 'CD', name: 'RD Congo', dialCode: '243', flag: '🇨🇩', nationalLengths: [9], example: '81 234 5678'),
  PhoneCountry(iso: 'FR', name: 'France', dialCode: '33', flag: '🇫🇷', nationalLengths: [9], example: '6 12 34 56 78'),
  PhoneCountry(iso: 'BE', name: 'Belgique', dialCode: '32', flag: '🇧🇪', nationalLengths: [8, 9], example: '470 12 34 56'),
];

PhoneCountry phoneCountryByIso(String iso) =>
    supportedPhoneCountries.firstWhere((c) => c.iso == iso, orElse: () => supportedPhoneCountries.first);

/// Chiffres du numéro national : séparateurs retirés, 0 initial retiré.
String nationalDigits(String value) {
  final digits = value.replaceAll(RegExp(r'[^0-9]'), '');
  return digits.startsWith('0') ? digits.substring(1) : digits;
}

/// Message d'erreur, ou null si le numéro national est plausible pour ce pays.
String? validateNationalNumber(PhoneCountry country, String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Veuillez entrer votre numéro';
  }
  if (RegExp(r'[^0-9\s.\-()]').hasMatch(value.trim())) {
    return 'Le numéro ne doit contenir que des chiffres';
  }
  if (!country.nationalLengths.contains(nationalDigits(value).length)) {
    return 'Numéro invalide pour ${country.name} (ex. : ${country.example})';
  }
  return null;
}

/// Numéro complet au format E.164, par exemple +33612345678.
String composeE164(PhoneCountry country, String national) => '+${country.dialCode}${nationalDigits(national)}';

/// Retrouve le pays et le numéro national d'un numéro E.164 connu
/// (préremplissage). Renvoie null si l'indicatif n'est pas pris en charge.
({PhoneCountry country, String national})? splitE164(String e164) {
  final digits = e164.replaceAll(RegExp(r'[^0-9]'), '');
  for (final country in supportedPhoneCountries) {
    if (digits.startsWith(country.dialCode)) {
      return (country: country, national: digits.substring(country.dialCode.length));
    }
  }
  return null;
}
