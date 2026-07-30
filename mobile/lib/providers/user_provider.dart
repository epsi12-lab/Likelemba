import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/api_service.dart';

/// Provider pour le profil de l'utilisateur connecté
final userProfileProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getProfile();
});

/// Provider pour la liste des tontines de l'utilisateur
final userTontinesProvider = FutureProvider<List<dynamic>>((ref) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontines();
});

/// Provider pour l'historique filtré par année (archivage)
final transactionsByYearProvider =
    FutureProvider.family<Map<String, dynamic>, int?>((ref, year) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTransactionsFiltered(year: year, limit: 100);
});
