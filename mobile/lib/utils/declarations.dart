import 'package:flutter/material.dart';
import 'theme.dart';

/// Moyens de paiement proposés, dans l'ordre d'affichage.
const paymentMethods = ['MOBILE_MONEY', 'BANK_TRANSFER', 'CASH', 'OTHER'];

String paymentMethodLabel(String? method) => switch (method) {
      'MOBILE_MONEY' => 'Mobile Money',
      'BANK_TRANSFER' => 'Virement bancaire',
      'CASH' => 'Espèces (remis en main propre)',
      'OTHER' => 'Autre moyen',
      _ => 'Non précisé',
    };

/// Teinte d'un statut, résolue selon le thème (clair ou sombre).
enum StatusTone { info, warning, success, danger, disputed, neutral }

Color statusToneColor(BuildContext context, StatusTone tone) {
  final c = context.appColors;
  return switch (tone) {
    StatusTone.info => c.info,
    StatusTone.warning => c.warning,
    StatusTone.success => c.success,
    StatusTone.danger => Theme.of(context).colorScheme.error,
    StatusTone.disputed => c.disputed,
    StatusTone.neutral => c.neutral,
  };
}

/// Libellé, teinte et icône d'un versement, y compris « pas encore déclaré ».
class DeclarationStatusStyle {
  const DeclarationStatusStyle(this.label, this.tone, this.icon, this.short);
  final String label;
  final StatusTone tone;
  final IconData icon;

  /// Libellé court pour les pastilles (« À valider »).
  final String short;

  Color colorOf(BuildContext context) => statusToneColor(context, tone);
}

DeclarationStatusStyle declarationStatusStyle(String? status) => switch (status) {
      'DECLARED' => const DeclarationStatusStyle('Déclaré, à valider', StatusTone.info, Icons.hourglass_top, 'À valider'),
      'NEEDS_INFO' => const DeclarationStatusStyle('Précision demandée', StatusTone.warning, Icons.help_outline, 'Précision'),
      'VALIDATED' => const DeclarationStatusStyle('Validé', StatusTone.success, Icons.check_circle, 'Validé'),
      'REFUSED' => const DeclarationStatusStyle('Refusé, à déclarer à nouveau', StatusTone.danger, Icons.cancel_outlined, 'Refusé'),
      'DISPUTED' => const DeclarationStatusStyle('Contesté par le bénéficiaire', StatusTone.disputed, Icons.report_outlined, 'Contesté'),
      _ => const DeclarationStatusStyle('Pas encore déclaré', StatusTone.neutral, Icons.radio_button_unchecked, 'À déclarer'),
    };

/// Phrase du fil d'activité. [names] associe un identifiant de membre à son nom.
String activityText(Map<String, dynamic> event, Map<String, String> names, {String? currentUserId}) {
  final actorId = event['actor']?['id'] as String?;
  String who(String? id, {String? fallback}) {
    if (id != null && id == currentUserId) return 'Vous';
    return (id != null ? names[id] : null) ?? fallback ?? 'Un membre';
  }

  final actor = who(actorId, fallback: event['actor']?['full_name'] as String?);
  final data = Map<String, dynamic>.from(event['data'] as Map? ?? {});
  final member = who(data['member_id'] as String?);
  final beneficiary = who(data['beneficiary_id'] as String?);
  final other = who(data['other_member_id'] as String?);

  // « Vous avez validé », « Alice a validé ».
  final has = actor == 'Vous' ? 'avez' : 'a';
  return switch (event['type']) {
    'MEMBER_JOINED' => '$actor $has rejoint la tontine',
    'MEMBER_LEFT' => '$actor $has quitté la tontine',
    'TONTINE_STARTED' => '$actor $has démarré la tontine ; premier tour pour ${beneficiary == 'Vous' ? 'vous' : beneficiary}',
    'DECLARATION_SUBMITTED' => '$actor $has déclaré ${actor == 'Vous' ? 'votre' : 'son'} versement',
    'DECLARATION_UPDATED' => '$actor $has complété ${actor == 'Vous' ? 'votre' : 'sa'} déclaration',
    'PROOF_ADDED' => '$actor $has joint une preuve à ${actor == 'Vous' ? 'votre' : 'sa'} déclaration',
    'DECLARATION_VALIDATED' => '$actor $has validé ${_of('le versement', 'votre versement', member)}',
    'DECLARATION_REFUSED' => '$actor $has refusé ${_of('la déclaration', 'votre déclaration', member)}',
    'INFO_REQUESTED' => member == 'Vous'
        ? '$actor vous $has demandé une précision'
        : '$actor $has demandé une précision à $member',
    'DECLARATION_DISPUTED' => '$actor $has contesté ${_of('le versement', 'votre versement', member)}',
    'RECEIPT_CONFIRMED' => '$actor $has confirmé la réception de la cagnotte',
    'CYCLE_CLOSED' => '$actor $has clôturé ${_of('le tour', 'votre tour', beneficiary)}',
    'SWAP_REQUESTED' => member == 'Vous'
        ? '$actor vous $has proposé d’échanger vos tours'
        : '$actor $has proposé à $member d’échanger leurs tours',
    'SWAP_ACCEPTED' => '$actor $has accepté d’échanger ${actor == 'Vous' ? 'votre' : 'son'} tour avec ${_obj(member)}',
    'SWAP_DECLINED' => '$actor $has refusé d’échanger ${actor == 'Vous' ? 'votre' : 'son'} tour avec ${_obj(member)}',
    'SWAP_CANCELLED' => '$actor $has annulé ${actor == 'Vous' ? 'votre' : 'sa'} demande d’échange',
    'SWAP_APPROVED' => '$actor $has approuvé l’échange de tours entre ${_obj(member)} et ${_obj(other)}',
    'SWAP_REJECTED' => '$actor $has refusé l’échange de tours entre ${_obj(member)} et ${_obj(other)}',
    'TONTINE_COMPLETED' => 'Tous les tours sont terminés',
    'SEASON_CREATED' => '$actor $has lancé la saison ${data['season'] ?? ''}'.trimRight(),
    'SEASON_DECLINED' => '$actor ne ${actor == 'Vous' ? 'participez' : 'participe'} pas à cette saison',
    'ADMIN_TRANSFERRED' => member == 'Vous'
        ? '$actor vous $has confié l’administration de la tontine'
        : '$actor $has confié l’administration de la tontine à $member',
    _ => 'Activité',
  };
}

/// Complément d'objet : « Chloé », ou « vous » pour l'utilisateur.
String _obj(String name) => name == 'Vous' ? 'vous' : name;

/// « le versement de Chloé », ou « votre versement » pour l'utilisateur.
String _of(String thing, String yours, String name) => name == 'Vous' ? yours : '$thing de $name';
