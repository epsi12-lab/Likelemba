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

// ---------------------------------------------------------------------------
// Relevé d'une tontine : tous les tours, et le versement de chaque membre
// ---------------------------------------------------------------------------

class TontineStatementRow {
  TontineStatementRow({this.userId = '', required this.name, required this.status, this.paidOn, this.method});

  final String userId;
  final String name;

  /// Statut de la déclaration, ou 'MISSING' si rien n'a été déclaré.
  final String status;
  final DateTime? paidOn;
  final String? method;
}

class TontineStatementRound {
  TontineStatementRound({
    required this.number,
    this.beneficiaryId = '',
    required this.beneficiary,
    required this.start,
    required this.end,
    required this.closed,
    required this.receiptConfirmed,
    required this.pot,
    required this.rows,
  });

  /// Tour tel que décrit par le tableau du tour (`GET /cycles/:id/board`).
  factory TontineStatementRound.fromBoard(Map board) {
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final rows = <TontineStatementRow>[];
    for (final c in (board['contributors'] as List? ?? const []).cast<Map>()) {
      final d = c['declaration'] as Map?;
      final refused = d?['status'] == 'REFUSED';
      rows.add(TontineStatementRow(
        userId: (c['user_id'] as String?) ?? '',
        name: (c['full_name'] as String?) ?? 'Membre',
        // Un refus non remplacé laisse le versement à faire.
        status: d == null || refused ? 'MISSING' : (d['status'] as String? ?? 'MISSING'),
        paidOn: d == null || refused ? null : parseApiDate(d['paid_on']),
        method: d == null || refused ? null : paymentMethodLabel(d['method'] as String?).split(' (').first,
      ));
    }
    rows.sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
    return TontineStatementRound(
      number: (cycle['number'] as num?)?.toInt() ?? 0,
      beneficiaryId: (cycle['beneficiary']?['id'] as String?) ?? '',
      beneficiary: (cycle['beneficiary']?['full_name'] as String?) ?? 'Bénéficiaire',
      start: parseApiDate(cycle['start_date']),
      end: parseApiDate(cycle['end_date']),
      closed: cycle['closed_at'] != null,
      receiptConfirmed: cycle['receipt_confirmed_at'] != null,
      pot: double.tryParse('${board['pot'] ?? ''}') ?? 0,
      rows: rows,
    );
  }

  final int number;
  final String beneficiaryId;
  final String beneficiary;
  final DateTime? start;
  final DateTime? end;
  final bool closed;
  final bool receiptConfirmed;
  final double pot;
  final List<TontineStatementRow> rows;

  int get validated => rows.where((r) => r.status == 'VALIDATED').length;
}

class TontineStatementSummary {
  TontineStatementSummary._(this.closedRounds, this.validatedCount, this.validatedAmount, this.toPay);

  final int closedRounds;
  final int validatedCount;

  /// Somme des versements validés, dans la devise de la tontine.
  final double validatedAmount;

  /// Versements encore à faire dans les tours non clôturés.
  final int toPay;

  static TontineStatementSummary of(List<TontineStatementRound> rounds, double contribution) {
    var validated = 0;
    var toPay = 0;
    for (final r in rounds) {
      validated += r.validated;
      if (!r.closed) toPay += r.rows.where((x) => x.status == 'MISSING').length;
    }
    return TontineStatementSummary._(
      rounds.where((r) => r.closed).length,
      validated,
      validated * contribution,
      toPay,
    );
  }
}

/// Case du tableau de synthèse : un membre dans un tour.
enum GridCell { receives, validated, pending, missing, none }

/// Tableau de synthèse du relevé : les membres en lignes, dans l'ordre où ils
/// ont reçu puis par nom, et les tours en colonnes.
class TontineGrid {
  TontineGrid._(this.members, this._cells, this.rounds);

  /// (identifiant, nom) de chaque membre apparu dans au moins un tour.
  final List<({String id, String name})> members;
  final Map<String, Map<int, GridCell>> _cells;
  final int rounds;

  GridCell cell(String memberId, int round) => _cells[memberId]?[round] ?? GridCell.none;

  static TontineGrid of(List<TontineStatementRound> rounds, int totalRounds) {
    final names = <String, String>{};
    final cells = <String, Map<int, GridCell>>{};
    final receivedOrder = <String>[];
    for (final r in rounds) {
      if (r.beneficiaryId.isNotEmpty) {
        names[r.beneficiaryId] = r.beneficiary;
        receivedOrder.add(r.beneficiaryId);
        (cells[r.beneficiaryId] ??= {})[r.number] = GridCell.receives;
      }
      for (final x in r.rows) {
        final id = x.userId.isEmpty ? x.name : x.userId;
        names[id] = x.name;
        (cells[id] ??= {})[r.number] = switch (x.status) {
          'VALIDATED' => GridCell.validated,
          'MISSING' => GridCell.missing,
          _ => GridCell.pending,
        };
      }
    }
    final others = names.keys.where((id) => !receivedOrder.contains(id)).toList()
      ..sort((a, b) => names[a]!.toLowerCase().compareTo(names[b]!.toLowerCase()));
    final order = [...receivedOrder.toSet(), ...others];
    return TontineGrid._(
      [for (final id in order) (id: id, name: names[id]!)],
      cells,
      totalRounds < rounds.length ? rounds.length : totalRounds,
    );
  }
}
