/// Valide un numéro de téléphone au format attendu pour la RDC : +243 suivi
/// de 9 chiffres — même forme que la validation `@IsPhoneNumber('CD')` déjà
/// appliquée côté backend. Donne un retour immédiat à la saisie plutôt que
/// de laisser un numéro mal formé échouer seulement au retour du serveur.
String? validateCongoPhone(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Veuillez entrer votre numéro';
  }

  final cleaned = value.replaceAll(RegExp(r'[\s-]'), '');

  if (!RegExp(r'^\+243\d{9}$').hasMatch(cleaned)) {
    return 'Numéro invalide (format attendu : +243 suivi de 9 chiffres)';
  }

  return null;
}
