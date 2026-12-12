import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/statement.dart';

StatementLine _line(String status, double amount, {String currency = 'EUR', String tontine = 'Famille'}) =>
    StatementLine.fromDeclaration({
      'paid_on': '2026-11-15',
      'tontine': {'name': tontine},
      'method': 'MOBILE_MONEY',
      'amount': amount.toStringAsFixed(2),
      'currency': currency,
      'status': status,
    });

void main() {
  test('totaux validés et en attente, par devise, refus exclus', () {
    final summary = StatementSummary.of([
      _line('VALIDATED', 50),
      _line('VALIDATED', 30, tontine: 'Cousins'),
      _line('VALIDATED', 25000, currency: 'CDF', tontine: 'Kinshasa'),
      _line('DECLARED', 50),
      _line('NEEDS_INFO', 30, tontine: 'Cousins'),
      _line('REFUSED', 50),
    ]);
    expect(summary.validated, {'EUR': 80, 'CDF': 25000});
    expect(summary.pending, {'EUR': 80});
    expect(summary.count, 6);
    expect(summary.validatedCount, 3);
    expect(summary.refusedCount, 1);
    expect(summary.tontines, ['Famille', 'Cousins', 'Kinshasa']);
  });

  test('lecture d’une déclaration', () {
    final l = _line('REFUSED', 12.5);
    expect(l.refused, isTrue);
    expect(l.method, 'Mobile Money');
    expect(l.paidOn, DateTime(2026, 11, 15));
    expect(StatementLine.fromDeclaration({'method': 'CASH'}).method, 'Espèces');
  });

  test('période du relevé', () {
    expect(statementPeriod(), 'Tout l’historique');
    expect(statementPeriod(year: 2026), 'Année 2026');
    expect(statementPeriod(year: 2026, search: ' Famille '), 'Année 2026 · « Famille »');
  });

  group('relevé d’une tontine', () {
    Map<String, dynamic> board({required int number, bool closed = false, List<Map<String, dynamic>> contributors = const []}) => {
          'cycle': {
            'number': number,
            'start_date': '2026-12-01',
            'end_date': '2026-12-31',
            'closed_at': closed ? '2026-12-31T17:00:00Z' : null,
            'receipt_confirmed_at': closed ? '2026-12-30T10:00:00Z' : null,
            'beneficiary': {'full_name': 'Marie Ilunga'},
          },
          'pot': '40.00',
          'contributors': contributors,
        };

    test('chaque membre, avec un refus non remplacé compté comme à verser', () {
      final round = TontineStatementRound.fromBoard(board(number: 2, contributors: [
        {'full_name': 'Paul', 'declaration': {'status': 'VALIDATED', 'paid_on': '2026-12-05', 'method': 'MOBILE_MONEY'}},
        {'full_name': 'Esther', 'declaration': {'status': 'REFUSED', 'paid_on': '2026-12-06', 'method': 'CASH'}},
        {'full_name': 'Jean', 'declaration': null},
      ]));
      expect(round.number, 2);
      expect(round.beneficiary, 'Marie Ilunga');
      expect(round.pot, 40);
      expect(round.rows.map((r) => r.name), ['Esther', 'Jean', 'Paul']);
      expect(round.rows.map((r) => r.status), ['MISSING', 'MISSING', 'VALIDATED']);
      expect(round.rows.last.paidOn, DateTime(2026, 12, 5));
      expect(round.validated, 1);
    });

    test('totaux : validés, tours clôturés, reste à verser des tours ouverts', () {
      final rounds = [
        TontineStatementRound.fromBoard(board(number: 1, closed: true, contributors: [
          {'full_name': 'Paul', 'declaration': {'status': 'VALIDATED', 'paid_on': '2026-11-05', 'method': 'CASH'}},
          {'full_name': 'Jean', 'declaration': {'status': 'VALIDATED', 'paid_on': '2026-11-06', 'method': 'CASH'}},
        ])),
        TontineStatementRound.fromBoard(board(number: 2, contributors: [
          {'full_name': 'Paul', 'declaration': {'status': 'DECLARED', 'paid_on': '2026-12-05', 'method': 'CASH'}},
          {'full_name': 'Marie', 'declaration': null},
        ])),
      ];
      final summary = TontineStatementSummary.of(rounds, 20);
      expect(summary.closedRounds, 1);
      expect(summary.validatedCount, 2);
      expect(summary.validatedAmount, 40);
      expect(summary.toPay, 1);
    });
  });

  test('synthèse : ordre de passage puis nom, une case par tour', () {
    Map<String, dynamic> b(int n, String benId, String benName, List<Map<String, dynamic>> contributors, {bool closed = true}) => {
          'cycle': {
            'number': n,
            'start_date': '2026-11-01',
            'closed_at': closed ? '2026-11-30T17:00:00Z' : null,
            'beneficiary': {'id': benId, 'full_name': benName},
          },
          'pot': '40',
          'contributors': contributors,
        };
    Map<String, dynamic> c(String id, String name, String? status) => {
          'user_id': id,
          'full_name': name,
          'declaration': status == null ? null : {'status': status, 'paid_on': '2026-11-05', 'method': 'CASH'},
        };
    final rounds = [
      TontineStatementRound.fromBoard(b(1, 'm', 'Marie', [c('p', 'Paul', 'VALIDATED'), c('j', 'Jean', 'VALIDATED')])),
      TontineStatementRound.fromBoard(b(2, 'p', 'Paul', [c('m', 'Marie', 'DECLARED'), c('j', 'Jean', null)], closed: false)),
    ];
    final grid = TontineGrid.of(rounds, 3);
    expect(grid.rounds, 3);
    expect(grid.members.map((m) => m.name), ['Marie', 'Paul', 'Jean']);
    expect(grid.cell('m', 1), GridCell.receives);
    expect(grid.cell('p', 1), GridCell.validated);
    expect(grid.cell('m', 2), GridCell.pending);
    expect(grid.cell('j', 2), GridCell.missing);
    expect(grid.cell('j', 3), GridCell.none);
  });
}
