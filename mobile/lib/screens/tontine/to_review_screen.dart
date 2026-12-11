import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../providers/user_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/dates.dart';
import '../../utils/declarations.dart';

/// Bandeau d'accueil : versements qui attendent la décision de l'utilisateur.
class ToReviewBanner extends ConsumerWidget {
  const ToReviewBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(toReviewProvider).value?.length ?? 0;
    if (count == 0) return const SizedBox.shrink();
    final scheme = Theme.of(context).colorScheme;
    return Card(
      color: scheme.tertiaryContainer,
      child: ListTile(
        leading: Icon(Icons.fact_check_outlined, color: scheme.onTertiaryContainer),
        title: Text(
          count == 1 ? '1 versement à valider' : '$count versements à valider',
          style: TextStyle(color: scheme.onTertiaryContainer, fontWeight: FontWeight.w600),
        ),
        subtitle: Text('Vérifiez puis validez ou refusez', style: TextStyle(color: scheme.onTertiaryContainer)),
        trailing: Icon(Icons.chevron_right, color: scheme.onTertiaryContainer),
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ToReviewScreen())),
      ),
    );
  }
}

/// Liste des versements à valider, toutes tontines confondues.
class ToReviewScreen extends ConsumerWidget {
  const ToReviewScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final itemsAsync = ref.watch(toReviewProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('À valider')),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(toReviewProvider),
        child: itemsAsync.when(
          data: (items) => items.isEmpty
              ? ListView(children: const [
                  SizedBox(height: 120),
                  Center(child: Text('Rien à valider pour le moment.')),
                ])
              : ListView.separated(
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final d = Map<String, dynamic>.from(items[index] as Map);
                    final style = declarationStatusStyle(d['status'] as String?);
                    final paidOn = parseApiDate(d['paid_on']);
                    return ListTile(
                      leading: Icon(style.icon, color: style.colorOf(context)),
                      title: Text('${d['member']?['full_name'] ?? 'Membre'} · ${formatMoney(d['amount'], d['currency'] as String?)}'),
                      subtitle: Text(
                        '${d['tontine']?['name'] ?? ''}\n'
                        '${paymentMethodLabel(d['method'] as String?)}${paidOn != null ? ', payé le ${formatDayMonthYear(paidOn)}' : ''}'
                        '${(d['proof_count'] as num? ?? 0) > 0 ? ', ${d['proof_count']} preuve(s)' : ', sans preuve'}'
                        '${d['status'] == 'DISPUTED' ? '\nContesté par le bénéficiaire' : ''}',
                      ),
                      isThreeLine: true,
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () {
                        final tontineId = d['tontine']?['id'] as String?;
                        if (tontineId == null) return;
                        // Cet écran est ouvert par-dessus le routeur : on le
                        // ferme avant d'ouvrir la tontine.
                        final router = GoRouter.of(context);
                        Navigator.pop(context);
                        router.goNamed('tontine-detail', pathParameters: {'id': tontineId});
                      },
                    );
                  },
                ),
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ListView(children: [
            const SizedBox(height: 120),
            Center(child: Text(apiErrorMessage(e, fallback: 'Chargement impossible.'))),
          ]),
        ),
      ),
    );
  }
}
