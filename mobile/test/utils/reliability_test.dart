import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/reliability.dart';

Map<String, dynamic> tontine({String method = 'FIXED', List<Map<String, dynamic>> rotation = const []}) => {
      'selection_method': method,
      'status': 'ACTIVE',
      'members': [
        {'user_id': 'a', 'role': 'ADMIN'},
        {'user_id': 'b', 'role': 'MEMBER'},
        {'user_id': 'c', 'role': 'MEMBER'},
        {'user_id': 'd', 'role': 'MEMBER'},
      ],
      'rotation': rotation,
    };

void main() {
  group('Reliability', () {
    test('nouveau membre', () {
      final r = Reliability.fromJson({'on_time': 0, 'total': 0, 'rate': null});
      expect(r.isNew, isTrue);
      expect(r.shortLabel, 'Nouveau');
    });

    test('libellés', () {
      final r = Reliability.fromJson({'on_time': 11, 'total': 12, 'rate': 92});
      expect(r.label, '92 % à l’heure sur 12 versements');
      expect(Reliability.fromJson({'on_time': 1, 'total': 1, 'rate': 100}).label, '100 % à l’heure sur 1 versement');
    });

    test('donnée absente traitée comme nouveau', () {
      expect(Reliability.fromJson(null).isNew, isTrue);
    });
  });

  group('Turn', () {
    test('libellés', () {
      expect(Turn.fromJson({'user_id': 'b', 'turn': 1, 'status': 'DONE'}).label, 'Déjà servi (tour 1)');
      expect(Turn.fromJson({'user_id': 'b', 'turn': 3, 'status': 'UPCOMING'}).label, 'Tour 3');
      expect(Turn.fromJson({'user_id': 'b', 'turn': null, 'status': 'UPCOMING'}).label, 'Tour tiré au sort');
    });
  });

  group('canProposeSwap', () {
    final rotation = [
      {'user_id': 'b', 'turn': 1, 'status': 'CURRENT'},
      {'user_id': 'c', 'turn': 2, 'status': 'UPCOMING'},
      {'user_id': 'd', 'turn': 3, 'status': 'UPCOMING'},
      {'user_id': 'a', 'turn': 4, 'status': 'UPCOMING'},
    ];

    test('entre deux membres dont le tour n’a pas commencé', () {
      expect(canProposeSwap(tontine: tontine(rotation: rotation), me: 'c', otherMembership: {'user_id': 'd', 'role': 'MEMBER'}, openSwaps: []), isTrue);
    });

    test('pas avec un tour commencé, l’admin, soi-même ou en tirage au sort', () {
      final t = tontine(rotation: rotation);
      expect(canProposeSwap(tontine: t, me: 'c', otherMembership: {'user_id': 'b', 'role': 'MEMBER'}, openSwaps: []), isFalse);
      expect(canProposeSwap(tontine: t, me: 'c', otherMembership: {'user_id': 'a', 'role': 'ADMIN'}, openSwaps: []), isFalse);
      expect(canProposeSwap(tontine: t, me: 'c', otherMembership: {'user_id': 'c', 'role': 'MEMBER'}, openSwaps: []), isFalse);
      expect(canProposeSwap(tontine: t, me: 'a', otherMembership: {'user_id': 'd', 'role': 'MEMBER'}, openSwaps: []), isFalse);
      expect(canProposeSwap(tontine: tontine(method: 'RANDOM'), me: 'c', otherMembership: {'user_id': 'd', 'role': 'MEMBER'}, openSwaps: []), isFalse);
    });

    test('pas si une demande est déjà ouverte', () {
      final open = [
        {'requester': {'id': 'd'}, 'target': {'id': 'x'}},
      ];
      expect(canProposeSwap(tontine: tontine(rotation: rotation), me: 'c', otherMembership: {'user_id': 'd', 'role': 'MEMBER'}, openSwaps: open), isFalse);
    });
  });
}
