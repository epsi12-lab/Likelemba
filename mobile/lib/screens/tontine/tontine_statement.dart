import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../services/api_service.dart';
import '../../services/pdf_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/statement.dart';
import '../../utils/tontine_settings.dart';

/// Relevé PDF d'une tontine, ouvert depuis ses réglages par n'importe quel
/// membre : chaque tour et le versement de chacun, comme dans l'historique.
Future<void> exportTontineStatement(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) async {
  final messenger = ScaffoldMessenger.of(context);
  final api = ref.read(apiServiceProvider);
  messenger.showSnackBar(const SnackBar(content: Text('Préparation du relevé…')));
  try {
    final cycles = (tontine['cycles'] as List? ?? const []).cast<Map>();
    final boards = await Future.wait(cycles.map((c) => api.getCycleBoard(c['id'] as String)));
    final rounds = boards.map(TontineStatementRound.fromBoard).toList()..sort((a, b) => a.number.compareTo(b.number));
    final members = (tontine['members'] as List? ?? const []).length;
    final currency = (tontine['currency'] as String?) ?? 'EUR';
    final contribution = double.tryParse('${tontine['amount_per_member'] ?? ''}') ?? 0;
    final status = switch (tontine['status']) {
      'COMPLETED' => 'Tontine terminée',
      'ACTIVE' => 'Tontine en cours',
      _ => 'Tontine en préparation',
    };
    messenger.hideCurrentSnackBar();
    await PdfService.generateTontineStatement(
      tontineName: [
        (tontine['name'] as String?) ?? 'Tontine',
        if (((tontine['season'] as num?)?.toInt() ?? 1) > 1) 'saison ${tontine['season']}',
      ].join(', '),
      details: 'Cotisation ${formatMoney(contribution, currency)} · '
          '${frequencyLabel(tontine['frequency'] as String?)} · $members membres · '
          '${selectionMethodLabel(tontine['selection_method'] as String?)}',
      statusLabel: status,
      currency: currency,
      contribution: contribution,
      totalRounds: members,
      rounds: rounds,
    );
  } catch (e) {
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de préparer le relevé.'))));
  }
}
