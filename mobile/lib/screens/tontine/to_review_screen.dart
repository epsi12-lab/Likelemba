import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../providers/user_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/dates.dart';
import '../../utils/declarations.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/ui.dart';

/// Bandeau d'accueil : versements qui attendent la décision de l'utilisateur.
class ToReviewBanner extends ConsumerWidget {
  const ToReviewBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(toReviewProvider).value?.length ?? 0;
    if (count == 0) return const SizedBox.shrink();
    final scheme = Theme.of(context).colorScheme;
    // Action du moment pour l'administrateur : même vert que les actions.
    return Card(
      color: scheme.primary,
      margin: const EdgeInsets.only(bottom: 4),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        leading: CircleAvatar(
          backgroundColor: scheme.onPrimary.withAlpha(36),
          child: Text('$count', style: TextStyle(color: scheme.onPrimary, fontWeight: FontWeight.w700)),
        ),
        title: Text(
          count == 1 ? '1 versement à valider' : '$count versements à valider',
          style: TextStyle(color: scheme.onPrimary, fontWeight: FontWeight.w600),
        ),
        subtitle: Text('Vérifiez la preuve, puis validez ou refusez', style: TextStyle(color: scheme.onPrimary.withAlpha(210))),
        trailing: Icon(Icons.arrow_forward, color: scheme.onPrimary),
        onTap: () {
          Haptics.tap();
          Navigator.push(context, MaterialPageRoute(builder: (_) => const ToReviewScreen()));
        },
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
                  SizedBox(height: 40),
                  EmptyState(
                    icon: Icons.task_alt,
                    title: 'Rien à valider',
                    message: 'Les versements déclarés par les membres apparaîtront ici, avec leurs preuves.',
                  ),
                ])
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: items.length,
                  itemBuilder: (context, index) {
                    final d = Map<String, dynamic>.from(items[index] as Map);
                    final disputed = d['status'] == 'DISPUTED';
                    final paidOn = parseApiDate(d['paid_on']);
                    final proofs = (d['proof_count'] as num? ?? 0).toInt();
                    final member = d['member'] as Map?;
                    return Card(
                      clipBehavior: Clip.antiAlias,
                      child: ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      leading: MemberAvatar(
                        userId: member?['id'] as String?,
                        name: (member?['full_name'] as String?) ?? 'Membre',
                      ),
                      title: Text(
                        '${member?['full_name'] ?? 'Membre'} · ${formatMoney(d['amount'], d['currency'] as String?)}',
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      subtitle: Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${d['tontine']?['name'] ?? ''} · ${paymentMethodLabel(d['method'] as String?)}'
                              '${paidOn != null ? ', payé le ${formatDayMonthYear(paidOn)}' : ''}',
                            ),
                            const SizedBox(height: 6),
                            Wrap(spacing: 6, runSpacing: 4, children: [
                              StatusPill(
                                label: disputed ? 'Contesté' : 'À valider',
                                tone: disputed ? StatusTone.disputed : StatusTone.info,
                              ),
                              StatusPill(
                                label: proofs > 0 ? '$proofs preuve${proofs > 1 ? 's' : ''}' : 'Sans preuve',
                                tone: proofs > 0 ? StatusTone.neutral : StatusTone.warning,
                                icon: proofs > 0 ? Icons.image_outlined : Icons.image_not_supported_outlined,
                              ),
                            ]),
                          ],
                        ),
                      ),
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
                    ),
                    );
                  },
                ),
          loading: () => const SkeletonList(padding: EdgeInsets.all(16)),
          error: (e, _) => ListView(children: [
            ErrorState(
              message: apiErrorMessage(e, fallback: 'Chargement impossible.'),
              onRetry: () => ref.invalidate(toReviewProvider),
            ),
          ]),
        ),
      ),
    );
  }
}
