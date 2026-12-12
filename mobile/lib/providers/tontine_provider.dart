import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/api_service.dart';

// autoDispose : évite d'afficher une liste de membres/transactions figée
// depuis la première visite de l'écran (ex: nouveaux membres invisibles tant
// qu'on ne force pas un refresh) — le cache est jeté à chaque sortie de
// l'écran et redemandé au serveur à la prochaine visite.
final tontineDetailsProvider = FutureProvider.autoDispose.family<Map<String, dynamic>, String>((ref, id) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontineDetails(id);
});

/// Filtres pour la liste des tontines (onglets, recherche, année).
class TontineListFilter {
  final List<String> status;
  final String search;
  final int? year;

  const TontineListFilter({this.status = const [], this.search = '', this.year});

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is TontineListFilter &&
          other.status.join(',') == status.join(',') &&
          other.search == search &&
          other.year == year);

  @override
  int get hashCode => Object.hash(status.join(','), search, year);
}

final tontineListProvider =
    FutureProvider.autoDispose.family<Map<String, dynamic>, TontineListFilter>((ref, filter) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontinesFiltered(
    status: filter.status,
    search: filter.search,
    year: filter.year,
  );
});

/// Tableau du tour en cours.
final cycleBoardProvider = FutureProvider.autoDispose.family<Map<String, dynamic>, String>((ref, cycleId) async {
  return ref.read(apiServiceProvider).getCycleBoard(cycleId);
});

/// Fil d'activité d'une tontine.
final tontineActivityProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, tontineId) async {
  return ref.read(apiServiceProvider).getTontineActivity(tontineId, limit: 50);
});

/// Fil d'échanges d'une déclaration.
final declarationCommentsProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, declarationId) async {
  return ref.read(apiServiceProvider).getDeclarationComments(declarationId);
});

/// Preuves d'une déclaration (liens valables 10 minutes : rechargées à l'ouverture).
final declarationProofsProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, declarationId) async {
  return ref.read(apiServiceProvider).getProofs(declarationId);
});

/// Photo de profil d'un membre. La clé change à chaque nouvelle photo :
/// l'ancienne version n'est plus demandée et sort du cache.
final avatarProvider = FutureProvider.family<Uint8List?, ({String userId, String avatarKey})>((ref, key) async {
  return ref.read(apiServiceProvider).getAvatarBytes(key.userId);
});

/// Demandes d'échange de tours d'une tontine.
final tontineSwapsProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, tontineId) async {
  return ref.read(apiServiceProvider).getSwaps(tontineId);
});

/// Demandes d'adhésion en attente d'une tontine (administrateur).
final joinRequestsProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, tontineId) async {
  return ref.read(apiServiceProvider).getJoinRequests(tontineId);
});

/// Mes invitations à une nouvelle saison.
final mySeasonInvitationsProvider = FutureProvider.autoDispose<List<dynamic>>((ref) async {
  return ref.read(apiServiceProvider).getMySeasonInvitations();
});

/// Réponses des anciens membres à une nouvelle saison (administrateur).
final seasonInvitationsProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, tontineId) async {
  return ref.read(apiServiceProvider).getSeasonInvitations(tontineId);
});

/// Mes demandes d'adhésion en attente.
final myJoinRequestsProvider = FutureProvider.autoDispose<List<dynamic>>((ref) async {
  return ref.read(apiServiceProvider).getMyJoinRequests();
});
