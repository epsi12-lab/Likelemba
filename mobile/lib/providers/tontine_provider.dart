import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/api_service.dart';

final tontineDetailsProvider = FutureProvider.family<Map<String, dynamic>, String>((ref, id) async {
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
    FutureProvider.family<Map<String, dynamic>, TontineListFilter>((ref, filter) async {
  final apiService = ref.read(apiServiceProvider);
  return apiService.getTontinesFiltered(
    status: filter.status,
    search: filter.search,
    year: filter.year,
  );
});
