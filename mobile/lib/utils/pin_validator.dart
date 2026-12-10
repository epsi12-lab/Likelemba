/// Règles d'un nouveau PIN, identiques à celles de l'API
/// (backend/src/modules/auth/pin-policy.ts) : 6 chiffres, ni tous
/// identiques, ni une suite croissante ou décroissante.
String? validateNewPin(String? value) {
  if (value == null || value.isEmpty) {
    return 'Veuillez saisir un PIN';
  }
  if (!RegExp(r'^\d{6}$').hasMatch(value)) {
    return 'Le PIN doit contenir exactement 6 chiffres';
  }
  if (isWeakPin(value)) {
    return 'PIN trop facile à deviner (chiffres identiques ou qui se suivent)';
  }
  return null;
}

bool isWeakPin(String pin) {
  if (RegExp(r'^(\d)\1+$').hasMatch(pin)) return true;
  final digits = pin.split('').map(int.parse).toList();
  final steps = <int>[
    for (var i = 1; i < digits.length; i++) digits[i] - digits[i - 1],
  ];
  return steps.every((s) => s == 1) || steps.every((s) => s == -1);
}

/// Code de vérification reçu par SMS ou WhatsApp : 6 chiffres.
String? validateOtp(String? value) {
  if (value == null || !RegExp(r'^\d{6}$').hasMatch(value)) {
    return 'Le code contient 6 chiffres';
  }
  return null;
}
