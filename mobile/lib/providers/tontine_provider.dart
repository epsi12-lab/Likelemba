import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/api_service.dart';

final tontineDetailsProvider = FutureProvider.family<Map<String, dynamic>, String>((ref, id) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontineDetails(id);
});
