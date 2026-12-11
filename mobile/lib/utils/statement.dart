/// Lignes et totaux du relevé PDF de mes versements.
library;

import 'dates.dart';
import 'declarations.dart';

/// Déclarations en cours d'examen : déclarées, à préciser, contestées.
const pendingStatuses = {'DECLARED', 'NEEDS_INFO', 'DISPUTED'};

class StatementLine {
  StatementLine({
    required this.paidOn,
    required this.tontine,
    required this.method,
    required this.amount,
    required this.currency,
    required this.status,
  });

  factory StatementLine.fromDeclaration(Map d) => StatementLine(
        paidOn: parseApiDate(d['paid_on']),
        tontine: (d['tontine']?['name'] as String?) ?? 'Tontine',
        method: paymentMethodLabel(d['method'] as String?).split(' (').first,
        amount: double.tryParse('${d['amount'] ?? ''}') ?? 0,
        currency: (d['currency'] as String?) ?? 'EUR',
        status: (d['status'] as String?) ?? '',
      );

  final DateTime? paidOn;
  final String tontine;
  final String method;
  final double amount;
  final String currency;
  final String status;

  bool get refused => status == 'REFUSED';
}

class StatementSummary {
  StatementSummary._(this.validated, this.pending, this.count, this.validatedCount, this.refusedCount, this.tontines);

  /// Totaux par devise, jamais additionnés entre devises.
  final Map<String, double> validated;
  final Map<String, double> pending;
  final int count;
  final int validatedCount;
  final int refusedCount;

  /// Tontines concernées, dans l'ordre d'apparition.
  final List<String> tontines;

  static StatementSummary of(List<StatementLine> lines) {
    final validated = <String, double>{};
    final pending = <String, double>{};
    final tontines = <String>[];
    var validatedCount = 0;
    var refusedCount = 0;
    for (final l in lines) {
      if (!tontines.contains(l.tontine)) tontines.add(l.tontine);
      if (l.status == 'VALIDATED') {
        validated[l.currency] = (validated[l.currency] ?? 0) + l.amount;
        validatedCount++;
      } else if (pendingStatuses.contains(l.status)) {
        pending[l.currency] = (pending[l.currency] ?? 0) + l.amount;
      } else if (l.refused) {
        refusedCount++;
      }
    }
    return StatementSummary._(validated, pending, lines.length, validatedCount, refusedCount, tontines);
  }
}

/// « Année 2026 », « Tout l'historique », complété par la recherche éventuelle.
String statementPeriod({int? year, String search = ''}) {
  final base = year == null ? 'Tout l’historique' : 'Année $year';
  return search.trim().isEmpty ? base : '$base · « ${search.trim()} »';
}
