import 'package:flutter/material.dart';
import 'theme.dart';

/// Ponctualité d'un membre telle que renvoyée par l'API (`reliability`).
class Reliability {
  const Reliability({required this.onTime, required this.total, required this.rate});

  factory Reliability.fromJson(dynamic json) {
    final map = json is Map ? json : const {};
    return Reliability(
      onTime: (map['on_time'] as num?)?.toInt() ?? 0,
      total: (map['total'] as num?)?.toInt() ?? 0,
      rate: (map['rate'] as num?)?.toInt(),
    );
  }

  final int onTime;
  final int total;

  /// Pourcentage à l'heure ; null pour un membre sans versement validé.
  final int? rate;

  bool get isNew => rate == null;

  /// « 92 % à l'heure sur 12 versements » ou « Nouveau membre ».
  String get label {
    if (isNew) return 'Nouveau : aucun versement validé';
    final plural = total > 1 ? 's' : '';
    return '$rate % à l’heure sur $total versement$plural';
  }

  /// Version courte pour les listes : « 92 % à l'heure » ou « Nouveau ».
  String get shortLabel => isNew ? 'Nouveau' : '$rate % à l’heure';

  Color color(BuildContext context) {
    if (isNew) return Theme.of(context).colorScheme.onSurfaceVariant;
    if (rate! >= 90) return context.appColors.success;
    if (rate! >= 70) return context.appColors.warning;
    return Theme.of(context).colorScheme.error;
  }
}

/// Place d'un membre dans l'ordre de passage (`rotation`).
class Turn {
  const Turn({required this.userId, required this.turn, required this.status});

  factory Turn.fromJson(Map json) => Turn(
        userId: json['user_id'] as String,
        turn: (json['turn'] as num?)?.toInt(),
        status: json['status'] as String,
      );

  final String userId;
  final int? turn;

  /// DONE, CURRENT ou UPCOMING.
  final String status;

  bool get started => status != 'UPCOMING';

  String get label => switch (status) {
        'DONE' => 'Déjà servi (tour $turn)',
        'CURRENT' => 'Reçoit la cagnotte de ce tour',
        _ => turn == null ? 'Tour tiré au sort' : 'Tour $turn',
      };
}

List<Turn> rotationOf(Map<String, dynamic> tontine) =>
    (tontine['rotation'] as List? ?? const []).cast<Map>().map(Turn.fromJson).toList();

/// Peut-on proposer un échange entre [me] et [other] ? Mêmes règles que l'API :
/// ordre fixe, tontine non terminée, deux membres hors administrateur dont le
/// tour n'a pas commencé, et aucune demande déjà ouverte pour l'un des deux.
bool canProposeSwap({
  required Map<String, dynamic> tontine,
  required String? me,
  required Map<String, dynamic> otherMembership,
  required List<dynamic> openSwaps,
}) {
  if (me == null || tontine['selection_method'] != 'FIXED' || tontine['status'] == 'COMPLETED') return false;
  final other = otherMembership['user_id'] as String?;
  if (other == null || other == me || otherMembership['role'] == 'ADMIN') return false;
  final members = (tontine['members'] as List? ?? const []).cast<Map>();
  final mine = members.where((m) => m['user_id'] == me).firstOrNull;
  if (mine == null || mine['role'] == 'ADMIN') return false;
  final started = {for (final t in rotationOf(tontine)) if (t.started) t.userId};
  if (started.contains(me) || started.contains(other)) return false;
  bool involved(Map s, String id) => s['requester']?['id'] == id || s['target']?['id'] == id;
  return !openSwaps.cast<Map>().any((s) => involved(s, me) || involved(s, other));
}

const openSwapStatuses = {'PENDING_TARGET', 'PENDING_ADMIN'};
