import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/api_service.dart';

// autoDispose : sans ça, le profil/les tontines d'un compte restaient en
// cache après une déconnexion/reconnexion sous un autre compte (l'écran
// affichait les anciennes données jusqu'à un refresh manuel). En autoDispose,
// le cache est jeté dès que plus aucun écran ne l'observe (ex: on quitte le
// profil pour se déconnecter) et redemandé au serveur à la prochaine visite.

/// Provider pour le profil de l'utilisateur connecté
final userProfileProvider = FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getProfile();
});

/// Provider pour la liste des tontines de l'utilisateur
final userTontinesProvider = FutureProvider.autoDispose<List<dynamic>>((ref) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontines();
});

/// Historique de mes déclarations, filtré par année (archivage).
final myDeclarationsByYearProvider =
    FutureProvider.autoDispose.family<Map<String, dynamic>, int?>((ref, year) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getMyDeclarations(year: year, limit: 100);
});

/// Déclarations qui attendent ma décision (admin, ou bénéficiaire pour l'admin).
final toReviewProvider = FutureProvider.autoDispose<List<dynamic>>((ref) async {
  return ref.read(apiServiceProvider).getDeclarationsToReview();
});

/// Centre de notifications (les plus récentes d'abord).
final notificationsProvider = FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  return ref.read(apiServiceProvider).getNotifications();
});

/// Nombre de notifications non lues (pastille de la cloche).
final unreadNotificationsProvider = FutureProvider.autoDispose<int>((ref) async {
  return ref.read(apiServiceProvider).getUnreadNotificationCount();
});

/// Préférences d'envoi push.
final notificationSettingsProvider = FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  return ref.read(apiServiceProvider).getNotificationSettings();
});
