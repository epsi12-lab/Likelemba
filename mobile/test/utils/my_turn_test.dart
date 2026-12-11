import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/my_turn.dart';

Map<String, dynamic> _tontine(String id, Map<String, dynamic>? turn, {String currency = 'EUR'}) => {
      'id': id,
      'name': 'Tontine $id',
      'currency': currency,
      'my_turn': turn,
    };

Map<String, dynamic> _turn({
  String role = 'PAYER',
  String? status,
  String due = '2027-01-15T17:00:00.000Z',
  String grace = '2027-01-18T17:00:00.000Z',
  int validated = 0,
  int expected = 4,
  bool received = false,
  int review = 0,
}) =>
    {
      'number': 2,
      'role': role,
      'my_status': status,
      'due_at': due,
      'grace_until': grace,
      'amount': '50.00',
      'pot': '200.00',
      'validated': validated,
      'expected': expected,
      'receipt_confirmed': received,
      'pending_review': review,
    };

MyTurn _t(String id, Map<String, dynamic> turn, {String currency = 'EUR'}) =>
    MyTurn.fromTontine(_tontine(id, turn, currency: currency))!;

void main() {
  test('pas de tour ouvert', () {
    expect(MyTurn.fromTontine(_tontine('a', null)), isNull);
  });

  test('action selon le statut de ma déclaration', () {
    expect(_t('a', _turn()).action, TurnAction.declare);
    expect(_t('a', _turn(status: 'REFUSED')).action, TurnAction.declare);
    expect(_t('a', _turn(status: 'NEEDS_INFO')).action, TurnAction.complete);
    expect(_t('a', _turn(status: 'DECLARED')).action, TurnAction.waiting);
    expect(_t('a', _turn(status: 'VALIDATED')).action, TurnAction.done);
    expect(_t('a', _turn(status: 'DISPUTED')).action, TurnAction.disputed);
  });

  test('bénéficiaire : collecte, confirmation, réception', () {
    expect(_t('a', _turn(role: 'BENEFICIARY', validated: 2)).action, TurnAction.collecting);
    expect(_t('a', _turn(role: 'BENEFICIARY', validated: 4)).action, TurnAction.confirmReceipt);
    expect(_t('a', _turn(role: 'BENEFICIARY', validated: 4, received: true)).action, TurnAction.received);
  });

  test('un versement déclaré ne compte plus comme dû', () {
    final totals = MoneyTotals.of([
      _t('a', _turn()),
      _t('b', _turn(status: 'DECLARED')),
      _t('c', _turn(status: 'VALIDATED')),
      _t('d', _turn(status: 'NEEDS_INFO')),
    ]);
    expect(totals.toPay, {'EUR': 100});
    expect(totals.awaitingValidation, {'EUR': 50});
    expect(totals.toReceive, isEmpty);
  });

  test('les devises ne s’additionnent pas ; cagnotte reçue exclue', () {
    final totals = MoneyTotals.of([
      _t('a', _turn()),
      _t('b', _turn(), currency: 'CDF'),
      _t('c', _turn(role: 'BENEFICIARY', validated: 1)),
      _t('d', _turn(role: 'BENEFICIARY', validated: 4, received: true)),
    ]);
    expect(totals.toPay, {'EUR': 50, 'CDF': 50});
    expect(totals.toReceive, {'EUR': 200});
  });

  test('tri par urgence', () {
    final sorted = sortByUrgency([
      _t('valide', _turn(status: 'VALIDATED', due: '2027-01-01T17:00:00Z')),
      _t('attente', _turn(status: 'DECLARED', due: '2027-01-02T17:00:00Z')),
      _t('loin', _turn(due: '2027-02-01T17:00:00Z')),
      _t('proche', _turn(due: '2027-01-10T17:00:00Z')),
      _t('a_valider', _turn(status: 'VALIDATED', review: 1, due: '2027-03-01T17:00:00Z')),
    ]);
    expect(sorted.map((t) => t.tontineId), ['proche', 'loin', 'a_valider', 'attente', 'valide']);
  });

  test('retard après le délai de grâce', () {
    final t = _t('a', _turn());
    expect(t.isLate(DateTime.utc(2027, 1, 17)), isFalse);
    expect(t.isLate(DateTime.utc(2027, 1, 19)), isTrue);
    expect(_t('a', _turn(status: 'DECLARED')).isLate(DateTime.utc(2027, 1, 19)), isFalse);
  });

  test('salutation et prénom', () {
    expect(greeting(DateTime(2026, 12, 11, 9)), 'Bonjour');
    expect(greeting(DateTime(2026, 12, 11, 17, 59)), 'Bonjour');
    expect(greeting(DateTime(2026, 12, 11, 18)), 'Bonsoir');
    expect(greeting(DateTime(2026, 12, 11, 2)), 'Bonsoir');
    expect(firstName('Jean Kabongo Mbuyi'), 'Jean');
    expect(firstName('  Marie  '), 'Marie');
  });

  test('résumé de la journée', () {
    final now = DateTime(2027, 1, 12, 10);
    expect(daySummary([], toReview: 0, now: now), 'Aucun tour en cours');
    expect(daySummary([_t('a', _turn(status: 'VALIDATED'))], toReview: 0, now: now), 'Tout est à jour');
    expect(
      daySummary([_t('a', _turn(due: '2027-01-14T17:00:00Z'))], toReview: 2, now: now),
      '1 versement à faire, échéance jeudi · 2 à valider',
    );
  });
}
