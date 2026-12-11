import 'package:flutter/material.dart';
import '../utils/currency.dart';
import '../utils/dates.dart';
import '../utils/declarations.dart';
import '../utils/my_turn.dart';

/// Libellé, teinte, icône et phrase d'explication de ma situation dans un tour.
class TurnStyle {
  const TurnStyle(this.label, this.tone, this.icon, this.sentence);
  final String label;
  final StatusTone tone;
  final IconData icon;
  final String sentence;
}

TurnStyle turnStyle(MyTurn t, {DateTime? now}) {
  final reference = now ?? DateTime.now();
  final amount = formatMoney(t.amount, t.currency);
  final pot = formatMoney(t.pot, t.currency);
  final due = t.dueAt != null ? formatDeadline(t.dueAt!, now: reference) : null;
  return switch (t.action) {
    TurnAction.declare when t.isLate(reference) =>
      TurnStyle('En retard', StatusTone.danger, Icons.schedule, 'Versez $amount et déclarez-le dès que possible'),
    TurnAction.declare => TurnStyle(
        'À verser', StatusTone.warning, Icons.payments_outlined, due != null ? 'Versez $amount, échéance $due' : 'Versez $amount'),
    TurnAction.complete =>
      const TurnStyle('Précision demandée', StatusTone.warning, Icons.help_outline, 'L’administrateur attend une précision'),
    TurnAction.waiting =>
      const TurnStyle('En attente', StatusTone.info, Icons.hourglass_top, 'Déclaré, en attente de validation'),
    TurnAction.done => const TurnStyle('Validé', StatusTone.success, Icons.check_circle, 'Votre versement est validé'),
    TurnAction.disputed =>
      const TurnStyle('Contesté', StatusTone.disputed, Icons.report_outlined, 'Le bénéficiaire conteste votre versement'),
    TurnAction.confirmReceipt =>
      TurnStyle('À confirmer', StatusTone.warning, Icons.savings_outlined, 'Tout est validé : confirmez la réception de $pot'),
    TurnAction.collecting => TurnStyle('Vous recevez', StatusTone.success, Icons.savings_outlined,
        'Vous recevez $pot · ${t.validated} sur ${t.expected} validé${t.validated > 1 ? 's' : ''}'),
    TurnAction.received => TurnStyle('Reçu', StatusTone.success, Icons.check_circle, 'Vous avez reçu $pot'),
  };
}
