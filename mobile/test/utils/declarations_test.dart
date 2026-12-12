import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/dates.dart';
import 'package:likelemba/utils/declarations.dart';

void main() {
  group('activityText', () {
    const names = {'a': 'Alice', 'b': 'Bruno', 'c': 'Chloé'};

    test('nomme l’auteur et le membre concerné', () {
      final text = activityText({
        'type': 'DECLARATION_VALIDATED',
        'actor': {'id': 'a', 'full_name': 'Alice'},
        'data': {'member_id': 'c'},
      }, names);
      expect(text, 'Alice a validé le versement de Chloé');
    });

    test('saisons : lancement et refus', () {
      expect(
        activityText({'type': 'SEASON_CREATED', 'actor': {'id': 'a', 'full_name': 'Alice'}, 'data': {'season': 2}}, names),
        'Alice a lancé la saison 2',
      );
      expect(
        activityText({'type': 'SEASON_DECLINED', 'actor': {'id': 'b', 'full_name': 'Bruno'}, 'data': {}}, names),
        'Bruno ne participe pas à cette saison',
      );
      expect(
        activityText({'type': 'SEASON_DECLINED', 'actor': {'id': 'b', 'full_name': 'Bruno'}, 'data': {}}, names,
            currentUserId: 'b'),
        'Vous ne participez pas à cette saison',
      );
    });

    test('transmission de l’administration', () {
      final event = {
        'type': 'ADMIN_TRANSFERRED',
        'actor': {'id': 'a', 'full_name': 'Alice'},
        'data': {'member_id': 'b'},
      };
      expect(activityText(event, names), 'Alice a confié l’administration de la tontine à Bruno');
      expect(activityText(event, names, currentUserId: 'b'), 'Alice vous a confié l’administration de la tontine');
    });

    test('dit « Vous » pour l’utilisateur connecté', () {
      final text = activityText({
        'type': 'RECEIPT_CONFIRMED',
        'actor': {'id': 'b', 'full_name': 'Bruno'},
        'data': {},
      }, names, currentUserId: 'b');
      expect(text, 'Vous avez confirmé la réception de la cagnotte');
    });

    test('accorde « vous » en complément', () {
      final text = activityText({
        'type': 'DECLARATION_VALIDATED',
        'actor': {'id': 'a', 'full_name': 'Alice'},
        'data': {'member_id': 'c'},
      }, names, currentUserId: 'c');
      expect(text, 'Alice a validé votre versement');
    });

    test('échanges de tours', () {
      expect(
        activityText({
          'type': 'SWAP_APPROVED',
          'actor': {'id': 'a', 'full_name': 'Alice'},
          'data': {'member_id': 'b', 'other_member_id': 'c'},
        }, names, currentUserId: 'c'),
        'Alice a approuvé l’échange de tours entre Bruno et vous',
      );
      expect(
        activityText({
          'type': 'SWAP_REQUESTED',
          'actor': {'id': 'b', 'full_name': 'Bruno'},
          'data': {'member_id': 'c'},
        }, names, currentUserId: 'c'),
        'Bruno vous a proposé d’échanger vos tours',
      );
    });

    test('reste lisible pour un membre parti', () {
      final text = activityText({
        'type': 'CYCLE_CLOSED',
        'actor': {'id': 'x', 'full_name': 'Xavier'},
        'data': {'beneficiary_id': 'z'},
      }, names);
      expect(text, 'Xavier a clôturé le tour de Un membre');
    });
  });

  test('chaque statut a un libellé, y compris l’absence de déclaration', () {
    for (final status in ['DECLARED', 'NEEDS_INFO', 'VALIDATED', 'REFUSED', 'DISPUTED', null]) {
      expect(declarationStatusStyle(status).label, isNotEmpty);
    }
    expect(declarationStatusStyle(null).label, 'Pas encore déclaré');
  });

  test('moyens de paiement', () {
    expect(paymentMethodLabel('MOBILE_MONEY'), 'Mobile Money');
    expect(paymentMethodLabel('inconnu'), 'Non précisé');
  });

  group('dates', () {
    test('format jour mois année', () {
      expect(formatDayMonthYear(DateTime(2026, 12, 28)), '28 déc. 2026');
    });

    test('date ISO', () {
      expect(isoDate(DateTime(2027, 3, 5)), '2027-03-05');
    });

    test('relatif', () {
      final now = DateTime(2026, 12, 11, 12);
      expect(formatRelative(now.subtract(const Duration(minutes: 5)), now: now), 'il y a 5 min');
      expect(formatRelative(now.subtract(const Duration(hours: 26)), now: now), 'hier');
      expect(formatRelative(DateTime(2026, 11, 1), now: now), '1 nov. 2026');
    });
  });
}
