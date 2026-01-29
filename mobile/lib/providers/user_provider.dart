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

/// Provider pour l'historique des transactions de l'utilisateur
final userTransactionsProvider = FutureProvider<List<dynamic>>((ref) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTransactions();
});
