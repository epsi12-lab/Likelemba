/// Où en est l'utilisateur dans le tour en cours de chaque tontine
/// (`my_turn` dans la liste des tontines), et ce qu'il doit faire.
library;

import 'dates.dart';

enum TurnAction {
  /// À verser puis déclarer (jamais déclaré, ou déclaration refusée).
  declare,

  /// L'administrateur a demandé une précision.
  complete,

  /// Déclaré, en attente de validation.
  waiting,

  /// Versement validé : rien à faire.
  done,

  /// Versement contesté par le bénéficiaire.
  disputed,

  /// Bénéficiaire : tout est validé, confirmer la réception.
  confirmReceipt,

  /// Bénéficiaire : les versements arrivent.
  collecting,

  /// Bénéficiaire : réception confirmée.
  received,
}

class MyTurn {
  MyTurn({
    required this.tontineId,
    required this.tontineName,
    required this.currency,
    required this.number,
    required this.isBeneficiary,
    required this.myStatus,
    required this.dueAt,
    required this.graceUntil,
    required this.amount,
    required this.pot,
    required this.validated,
    required this.expected,
    required this.receiptConfirmed,
    required this.pendingReview,
  });

  final String tontineId;
  final String tontineName;
  final String currency;
  final int number;
  final bool isBeneficiary;
  final String? myStatus;
  final DateTime? dueAt;
  final DateTime? graceUntil;
  final double amount;
  final double pot;
  final int validated;
  final int expected;
  final bool receiptConfirmed;
  final int pendingReview;

  /// Null si la tontine n'a pas de tour ouvert.
  static MyTurn? fromTontine(Map tontine) {
    final t = tontine['my_turn'];
    if (t is! Map) return null;
    double money(dynamic v) => double.tryParse(v?.toString() ?? '') ?? 0;
    return MyTurn(
      tontineId: tontine['id'] as String,
      tontineName: (tontine['name'] as String?) ?? 'Tontine',
      currency: (tontine['currency'] as String?) ?? 'EUR',
      number: (t['number'] as num?)?.toInt() ?? 1,
      isBeneficiary: t['role'] == 'BENEFICIARY',
      myStatus: t['my_status'] as String?,
      dueAt: parseApiDate(t['due_at']),
      graceUntil: parseApiDate(t['grace_until']),
      amount: money(t['amount']),
      pot: money(t['pot']),
      validated: (t['validated'] as num?)?.toInt() ?? 0,
      expected: (t['expected'] as num?)?.toInt() ?? 0,
      receiptConfirmed: t['receipt_confirmed'] == true,
      pendingReview: (t['pending_review'] as num?)?.toInt() ?? 0,
    );
  }

  TurnAction get action {
    if (isBeneficiary) {
      if (receiptConfirmed) return TurnAction.received;
      if (expected > 0 && validated >= expected) return TurnAction.confirmReceipt;
      return TurnAction.collecting;
    }
    return switch (myStatus) {
      null || 'REFUSED' => TurnAction.declare,
      'NEEDS_INFO' => TurnAction.complete,
      'DECLARED' => TurnAction.waiting,
      'DISPUTED' => TurnAction.disputed,
      _ => TurnAction.done,
    };
  }

  /// Quelque chose attend l'utilisateur (verser, préciser, confirmer, valider).
  bool get needsMe =>
      pendingReview > 0 ||
      const {TurnAction.declare, TurnAction.complete, TurnAction.confirmReceipt}.contains(action);

  /// L'échéance (fin du délai de grâce comprise) est passée sans versement.
  bool isLate(DateTime now) =>
      action == TurnAction.declare && graceUntil != null && now.isAfter(graceUntil!);

  double get progress => expected == 0 ? 0 : validated / expected;
}

/// Trie par urgence : ce qui attend l'utilisateur d'abord (le plus proche
/// en premier), puis ce qui attend les autres, puis ce qui est réglé.
List<MyTurn> sortByUrgency(List<MyTurn> turns) {
  int rank(MyTurn t) {
    if (t.needsMe) return 0;
    if (const {TurnAction.waiting, TurnAction.collecting, TurnAction.disputed}.contains(t.action)) return 1;
    return 2;
  }

  final far = DateTime(9999);
  return [...turns]..sort((a, b) {
      final r = rank(a).compareTo(rank(b));
      if (r != 0) return r;
      return (a.dueAt ?? far).compareTo(b.dueAt ?? far);
    });
}

/// Montants par devise : jamais additionnés entre devises.
class MoneyTotals {
  final toPay = <String, double>{};
  final awaitingValidation = <String, double>{};
  final toReceive = <String, double>{};

  static MoneyTotals of(Iterable<MyTurn> turns) {
    final totals = MoneyTotals();
    void add(Map<String, double> map, String currency, double value) =>
        map[currency] = (map[currency] ?? 0) + value;
    for (final t in turns) {
      switch (t.action) {
        case TurnAction.declare:
        case TurnAction.complete:
          add(totals.toPay, t.currency, t.amount);
        case TurnAction.waiting:
          add(totals.awaitingValidation, t.currency, t.amount);
        case TurnAction.collecting:
        case TurnAction.confirmReceipt:
          add(totals.toReceive, t.currency, t.pot);
        default:
          break;
      }
    }
    return totals;
  }
}

/// « Bonjour » de 5 h à 18 h, « Bonsoir » ensuite.
String greeting(DateTime now) => now.hour >= 5 && now.hour < 18 ? 'Bonjour' : 'Bonsoir';

/// Prénom pour la salutation : le premier mot du nom.
String firstName(String? fullName) {
  final words = (fullName ?? '').trim().split(RegExp(r'\s+'));
  return words.first;
}

/// Résumé de la journée sous la salutation.
String daySummary(List<MyTurn> turns, {required int toReview, DateTime? now}) {
  final toDeclare = turns.where((t) => t.action == TurnAction.declare || t.action == TurnAction.complete).toList();
  final toConfirm = turns.where((t) => t.action == TurnAction.confirmReceipt).length;
  final parts = <String>[];
  if (toDeclare.isNotEmpty) {
    final next = sortByUrgency(toDeclare).first.dueAt;
    final n = toDeclare.length;
    final when = next != null ? ', échéance ${formatDeadline(next, now: now)}' : '';
    parts.add('$n versement${n > 1 ? 's' : ''} à faire$when');
  }
  if (toReview > 0) parts.add('$toReview à valider');
  if (toConfirm > 0) parts.add('$toConfirm réception${toConfirm > 1 ? 's' : ''} à confirmer');
  if (parts.isEmpty) return turns.isEmpty ? 'Aucun tour en cours' : 'Tout est à jour';
  return parts.join(' · ');
}
