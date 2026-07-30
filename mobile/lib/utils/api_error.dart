import 'package:dio/dio.dart';

/// Extrait un message d'erreur lisible à partir d'une exception d'appel API.
///
/// Le backend renvoie un champ `message` (string ou liste de strings pour les
/// erreurs de validation) déjà rédigé pour l'utilisateur final — on l'utilise
/// en priorité plutôt que d'afficher le toString() brut de l'exception Dio
/// (qui expose le code HTTP, l'URL, les en-têtes, etc.).
String apiErrorMessage(
  Object error, {
  String fallback = 'Une erreur est survenue. Veuillez réessayer.',
}) {
  // Message local levé directement dans l'app (ex: `throw 'texte'`), déjà
  // rédigé pour l'utilisateur.
  if (error is String && error.isNotEmpty) {
    return error;
  }

  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map) {
      final message = data['message'];
      if (message is List && message.isNotEmpty) {
        return message.join('\n');
      }
      if (message is String && message.isNotEmpty) {
        return message;
      }
    }

    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return 'Le serveur met trop de temps à répondre. Réessayez.';
      case DioExceptionType.connectionError:
        return 'Impossible de contacter le serveur. Vérifiez votre connexion internet.';
      default:
        return fallback;
    }
  }

  return fallback;
}
