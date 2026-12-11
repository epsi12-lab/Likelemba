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
}
