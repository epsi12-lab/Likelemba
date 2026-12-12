import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../providers/tontine_provider.dart';
import '../../providers/user_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/declarations.dart';
import '../../utils/theme.dart';
import '../../utils/tontine_settings.dart';
import '../../widgets/ui.dart';

/// Saisons voisines (`seasons` de `GET /tontines/:id`).
Map<String, dynamic> seasonsOf(Map<String, dynamic> tontine) =>
    Map<String, dynamic>.from(tontine['seasons'] as Map? ?? const {});

/// Fin d'une tontine : relance d'une nouvelle saison par l'administrateur,
/// ou lien vers la saison suivante quand elle existe.
class CompletedTontineCard extends ConsumerStatefulWidget {
  const CompletedTontineCard({super.key, required this.tontine});
  final Map<String, dynamic> tontine;

  @override
  ConsumerState<CompletedTontineCard> createState() => _CompletedTontineCardState();
}

class _CompletedTontineCardState extends ConsumerState<CompletedTontineCard> {
  bool _busy = false;

  Future<void> _relaunch() async {
    final tontine = widget.tontine;
    final season = ((tontine['season'] as num?)?.toInt() ?? 1) + 1;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Lancer la saison $season'),
        content: Text(
          'Une nouvelle tontine « ${tontine['name']} » est créée avec les mêmes réglages, '
          'que vous pourrez modifier avant de la démarrer.\n\n'
          'Les membres de cette saison reçoivent une invitation : chacun dit s’il participe, sans code ni demande. '
          'Ceux qui n’ont pas répondu au démarrage n’en font pas partie.\n\n'
          'Cette saison-ci reste terminée, avec tout son historique.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Lancer')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    final messenger = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    try {
      final created = await ref.read(apiServiceProvider).relaunchTontine(tontine['id'] as String);
      Haptics.success();
      ref.invalidate(userTontinesProvider);
      ref.invalidate(tontineListProvider);
      ref.invalidate(tontineDetailsProvider(tontine['id'] as String));
      final invited = (created['invited'] as num?)?.toInt() ?? 0;
      messenger.showSnackBar(SnackBar(
        content: Text(invited == 0
            ? 'Saison $season créée.'
            : 'Saison $season créée : $invited membre${invited > 1 ? 's' : ''} invité${invited > 1 ? 's' : ''}.'),
      ));
      router.goNamed('tontine-detail', pathParameters: {'id': created['id'] as String});
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      messenger.showSnackBar(SnackBar(content: Text(apiErrorMessage(e, fallback: 'Relance impossible.'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final seasons = seasonsOf(widget.tontine);
    final next = seasons['next'] as Map?;
    final canRelaunch = seasons['can_relaunch'] == true;
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Icon(Icons.celebration_outlined, color: context.appColors.gold),
                  const SizedBox(width: 12),
                  Expanded(child: Text('Tontine terminée', style: text.titleMedium)),
                ],
              ),
              const SizedBox(height: 6),
              Text('Chaque membre a reçu son tour. L’historique reste consultable.', style: text.bodyMedium),
              if (canRelaunch) ...[
                const SizedBox(height: 12),
                Text(
                  'Le groupe veut continuer ? Lancez une nouvelle saison avec les mêmes personnes.',
                  style: text.bodySmall,
                ),
                const SizedBox(height: 8),
                FilledButton.icon(
                  onPressed: _busy ? null : _relaunch,
                  icon: _busy
                      ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.autorenew),
                  label: const Text('Relancer une nouvelle saison'),
                ),
              ],
              if (next != null) ...[
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => context.goNamed('tontine-detail', pathParameters: {'id': next['id'] as String}),
                  icon: const Icon(Icons.arrow_forward),
                  label: Text('Voir la saison ${next['season']}'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Lien vers la saison précédente, pour une saison 2 et suivantes.
class PreviousSeasonLink extends StatelessWidget {
  const PreviousSeasonLink({super.key, required this.tontine});
  final Map<String, dynamic> tontine;

  @override
  Widget build(BuildContext context) {
    final previous = seasonsOf(tontine)['previous'] as Map?;
    if (previous == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 0, 16, 4),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: () => context.pushNamed('tontine-detail', pathParameters: {'id': previous['id'] as String}),
          icon: const Icon(Icons.history),
          label: Text('Saison ${previous['season']} : historique'),
        ),
      ),
    );
  }
}

/// Réponses des anciens membres, pour l'administrateur d'une nouvelle saison.
class SeasonInvitationsSection extends ConsumerWidget {
  const SeasonInvitationsSection({super.key, required this.tontineId});
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final invitations = ref.watch(seasonInvitationsProvider(tontineId)).value ?? const [];
    // Ceux qui ont accepté apparaissent déjà dans la liste des membres.
    final open = invitations.cast<Map>().where((i) => i['status'] != 'ACCEPTED').toList();
    if (open.isEmpty) return const SizedBox.shrink();
    final waiting = open.where((i) => i['status'] == 'PENDING').length;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Invitations à la saison', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 4),
          Text(
            waiting == 0
                ? 'Tout le monde a répondu.'
                : '$waiting réponse${waiting > 1 ? 's' : ''} attendue${waiting > 1 ? 's' : ''}. '
                    'Sans réponse au démarrage, l’invitation expire.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 8),
          for (final i in open)
            Card(
              child: ListTile(
                title: Text((i['user']?['full_name'] as String?) ?? 'Membre'),
                trailing: switch (i['status']) {
                  'DECLINED' => const StatusPill(label: 'Ne participe pas', tone: StatusTone.neutral),
                  'EXPIRED' => const StatusPill(label: 'Sans réponse', tone: StatusTone.neutral),
                  _ => const StatusPill(label: 'En attente', tone: StatusTone.info),
                },
              ),
            ),
        ],
      ),
    );
  }
}

/// Invitations reçues, sur l'accueil : « Je participe » ou « Je ne participe pas ».
class MySeasonInvitations extends ConsumerWidget {
  const MySeasonInvitations({super.key});

  Future<void> _answer(BuildContext context, WidgetRef ref, Map invitation, bool accept) async {
    final messenger = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    final t = invitation['tontine'] as Map;
    if (!accept) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text('Ne pas participer à la saison ${t['season']} ?'),
          content: const Text('Vous ne ferez pas partie de cette saison. L’historique des saisons précédentes reste consultable.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Confirmer')),
          ],
        ),
      );
      if (ok != true) return;
    }
    try {
      final id = await ref.read(apiServiceProvider).answerSeasonInvitation(invitation['id'] as String, accept: accept);
      ref.invalidate(mySeasonInvitationsProvider);
      ref.invalidate(userTontinesProvider);
      ref.invalidate(tontineListProvider);
      if (accept) {
        Haptics.success();
        messenger.showSnackBar(SnackBar(content: Text('Vous participez à la saison ${t['season']}.')));
        if (id != null) router.goNamed('tontine-detail', pathParameters: {'id': id});
      } else {
        messenger.showSnackBar(const SnackBar(content: Text('Réponse envoyée à l’administrateur.')));
      }
    } catch (e) {
      ref.invalidate(mySeasonInvitationsProvider);
      messenger.showSnackBar(SnackBar(content: Text(apiErrorMessage(e, fallback: 'Réponse non envoyée.'))));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final invitations = ref.watch(mySeasonInvitationsProvider).value ?? const [];
    if (invitations.isEmpty) return const SizedBox.shrink();
    final colors = context.appColors;
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader('Nouvelle saison'),
        for (final i in invitations.cast<Map>())
          Card(
            color: colors.goldContainer,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Saison ${i['tontine']['season']} · ${i['tontine']['name']}',
                    style: text.titleMedium?.copyWith(color: colors.onGoldContainer),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${formatMoney(i['tontine']['amount_per_member'], i['tontine']['currency'] as String?)} par tour · '
                    '${frequencyLabel(i['tontine']['frequency'] as String?)}'
                    '${i['tontine']['admin'] != null ? ' · organisée par ${i['tontine']['admin']}' : ''}',
                    style: text.bodySmall?.copyWith(color: colors.onGoldContainer),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => _answer(context, ref, i, false),
                          child: const Text('Je ne participe pas'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton(
                          onPressed: () => _answer(context, ref, i, true),
                          child: const Text('Je participe'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
