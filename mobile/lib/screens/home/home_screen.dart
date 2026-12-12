import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../services/api_service.dart';
import '../../providers/user_provider.dart';
import '../../providers/tontine_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/theme.dart';
import '../../utils/tontine_settings.dart';
import '../../utils/my_turn.dart';
import '../../utils/declarations.dart';
import '../../widgets/ui.dart';
import '../../widgets/turn_style.dart';
import '../tontine/to_review_screen.dart';
import '../tontine/seasons_section.dart';
import '../notifications/notifications_screen.dart';
import '../../services/push_service.dart';
import '../profile/profile_screen.dart' show DeclarationHistoryScreen;

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(userProfileProvider);
    final tontinesAsync = ref.watch(userTontinesProvider);
    final toReview = ref.watch(toReviewProvider).value?.length ?? 0;
    final colors = context.appColors;

    Future<void> refresh() async {
      ref.invalidate(userProfileProvider);
      ref.invalidate(userTontinesProvider);
      ref.invalidate(toReviewProvider);
      ref.invalidate(unreadNotificationsProvider);
      ref.invalidate(myJoinRequestsProvider);
      ref.invalidate(mySeasonInvitationsProvider);
    }

    return PushGate(
      child: Scaffold(
        appBar: AppBar(
          centerTitle: false,
          titleSpacing: 0,
          leading: Padding(
            padding: const EdgeInsets.only(left: 16, top: 14, bottom: 14),
            child: SvgPicture.asset('assets/images/logo_mark_white.svg', semanticsLabel: 'Likelemba'),
          ),
          title: const Text('likelemba'),
          actions: const [NotificationBell()],
        ),
        body: RefreshIndicator(
          onRefresh: refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: EdgeInsets.zero,
            children: [
              _HomeHeader(
                name: userAsync.value?['full_name'] as String?,
                tontines: tontinesAsync.value,
                toReview: toReview,
                colors: colors,
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const ToReviewBanner(),
                    const MySeasonInvitations(),
                    const _MyJoinRequests(),
                    SectionHeader(
                      'Mes tours en cours',
                      trailing: TextButton(
                        onPressed: () => context.goNamed('tontines'),
                        child: const Text('Toutes mes tontines'),
                      ),
                    ),
                    tontinesAsync.when(
                      data: (tontines) => _buildTurns(context, tontines),
                      loading: () => const SkeletonList(count: 2, shrinkWrap: true),
                      error: (e, _) => ErrorState(
                        message: apiErrorMessage(e, fallback: 'Vérifiez votre connexion.'),
                        onRetry: refresh,
                      ),
                    ),
                    const SectionHeader('Actions rapides'),
                    _buildQuickActions(context),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTurns(BuildContext context, List<dynamic> tontines) {
    final turns = sortByUrgency([
      for (final t in tontines)
        if (t is Map && t['status'] == 'ACTIVE') MyTurn.fromTontine(t),
    ].whereType<MyTurn>().toList());
    final pending = tontines.where((t) => t is Map && t['status'] == 'PENDING').toList();

    if (turns.isEmpty && pending.isEmpty) {
      return Card(
        child: EmptyState(
          icon: Icons.groups_outlined,
          title: 'Lancez votre première tontine',
          message: 'Créez une tontine pour vos proches, ou rejoignez-en une avec un code d’invitation.',
          action: FilledButton.icon(
            onPressed: () => context.goNamed('create-tontine'),
            icon: const Icon(Icons.add),
            label: const Text('Créer une tontine'),
          ),
        ),
      );
    }

    return Column(
      children: [
        for (final t in turns) _TurnCard(turn: t),
        for (final t in pending)
          Card(
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
                child: Icon(Icons.hourglass_empty, color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
              title: Text(t['name'] as String? ?? 'Tontine'),
              subtitle: Text('En préparation · ${t['member_count'] ?? 0} membre${((t['member_count'] as num?) ?? 0) > 1 ? 's' : ''}'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.goNamed('tontine-detail', pathParameters: {'id': t['id'] as String}),
            ),
          ),
      ],
    );
  }

  Widget _buildQuickActions(BuildContext context) {
    Widget action(IconData icon, String label, VoidCallback onTap) => Expanded(
          child: Card(
            margin: EdgeInsets.zero,
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () {
                Haptics.tap();
                onTap();
              },
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
                child: Column(
                  children: [
                    Icon(icon, color: Theme.of(context).colorScheme.primary, size: 26),
                    const SizedBox(height: 8),
                    Text(label, style: Theme.of(context).textTheme.labelMedium, textAlign: TextAlign.center),
                  ],
                ),
              ),
            ),
          ),
        );

    return Row(
      children: [
        action(Icons.add_circle_outline, 'Créer une tontine', () => context.goNamed('create-tontine')),
        const SizedBox(width: 10),
        action(Icons.group_add_outlined, 'Rejoindre', () {
          showDialog(context: context, builder: (context) => const JoinTontineDialog());
        }),
        const SizedBox(width: 10),
        action(Icons.receipt_long_outlined, 'Mes versements', () {
          Navigator.push(context, MaterialPageRoute(builder: (context) => const DeclarationHistoryScreen()));
        }),
      ],
    );
  }
}

/// Mes demandes d'adhésion en attente de l'administrateur.
class _MyJoinRequests extends ConsumerWidget {
  const _MyJoinRequests();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requests = ref.watch(myJoinRequestsProvider).value ?? const [];
    if (requests.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader('Demandes envoyées'),
        for (final r in requests.cast<Map>())
          Card(
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: context.appColors.infoContainer,
                child: Icon(Icons.hourglass_top, color: context.appColors.info),
              ),
              title: Text((r['tontine']?['name'] as String?) ?? 'Tontine'),
              subtitle: const Text('En attente de l’administrateur'),
              trailing: const StatusPill(label: 'En attente', tone: StatusTone.info),
            ),
          ),
      ],
    );
  }
}

/// En-tête ardoise : salutation selon l'heure, résumé de la journée et
/// totaux par devise.
class _HomeHeader extends StatelessWidget {
  const _HomeHeader({required this.name, required this.tontines, required this.toReview, required this.colors});

  final String? name;
  final List<dynamic>? tontines;
  final int toReview;
  final AppColors colors;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final now = DateTime.now();
    final turns = [
      for (final t in tontines ?? const [])
        if (t is Map && t['status'] == 'ACTIVE') MyTurn.fromTontine(t),
    ].whereType<MyTurn>().toList();
    final totals = MoneyTotals.of(turns);
    final hello = name == null ? greeting(now) : '${greeting(now)}, ${firstName(name)}';

    String show(Map<String, double> map) =>
        map.isEmpty ? 'Rien' : map.entries.map((e) => formatMoney(e.value, e.key)).join('\n');

    return Container(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 22),
      decoration: BoxDecoration(
        color: colors.header,
        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(28)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(hello, style: text.headlineSmall?.copyWith(color: colors.onHeader)),
          const SizedBox(height: 4),
          tontines == null
              ? const SkeletonBox(width: 180, height: 14)
              : Text(
                  daySummary(turns, toReview: toReview, now: now),
                  style: text.bodyMedium?.copyWith(color: colors.onHeader.withAlpha(200)),
                ),
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _HeaderTile(label: 'À verser', value: show(totals.toPay), colors: colors, loading: tontines == null),
              const SizedBox(width: 10),
              _HeaderTile(label: 'En attente', value: show(totals.awaitingValidation), colors: colors, loading: tontines == null),
              const SizedBox(width: 10),
              _HeaderTile(label: 'À recevoir', value: show(totals.toReceive), colors: colors, loading: tontines == null, accent: true),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeaderTile extends StatelessWidget {
  const _HeaderTile({required this.label, required this.value, required this.colors, required this.loading, this.accent = false});

  final String label;
  final String value;
  final AppColors colors;
  final bool loading;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        decoration: BoxDecoration(
          color: colors.onHeader.withAlpha(22),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: text.labelMedium?.copyWith(color: colors.onHeader.withAlpha(190))),
            const SizedBox(height: 6),
            loading
                ? const SkeletonBox(width: 60, height: 16)
                : Text(
                    value,
                    style: text.titleSmall?.copyWith(color: accent ? colors.gold : colors.onHeader),
                  ),
          ],
        ),
      ),
    );
  }
}

/// Une tontine dans « Mes tours en cours » : progression du tour et ce que
/// l'utilisateur doit faire.
class _TurnCard extends StatelessWidget {
  const _TurnCard({required this.turn});

  final MyTurn turn;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final style = turnStyle(turn);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.goNamed('tontine-detail', pathParameters: {'id': turn.tontineId}),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              ProgressRing(
                value: turn.progress,
                size: 50,
                stroke: 5,
                color: turn.isBeneficiary ? context.appColors.gold : scheme.primary,
                center: Text('${turn.validated}/${turn.expected}', style: text.labelSmall),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(turn.tontineName, style: text.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 2),
                    Text(
                      'Tour ${turn.number} · ${style.sentence}',
                      style: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    if (turn.pendingReview > 0) ...[
                      const SizedBox(height: 6),
                      StatusPill(
                        label: '${turn.pendingReview} à valider',
                        tone: StatusTone.info,
                        icon: Icons.fact_check_outlined,
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusPill(label: style.label, tone: style.tone),
            ],
          ),
        ),
      ),
    );
  }
}

class JoinTontineDialog extends ConsumerStatefulWidget {
  const JoinTontineDialog({super.key});

  @override
  ConsumerState<JoinTontineDialog> createState() => _JoinTontineDialogState();
}

class _JoinTontineDialogState extends ConsumerState<JoinTontineDialog> {
  final _codeController = TextEditingController();
  bool _isLoading = false;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Rejoindre une tontine'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _codeController,
            decoration: InputDecoration(
              labelText: 'Code d\'invitation',
              hintText: 'LIK-XXXX-XXXX',
              suffixIcon: IconButton(
                icon: const Icon(Icons.qr_code_scanner),
                onPressed: () async {
                  final result = await Navigator.push<String>(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const QRScannerScreen(),
                    ),
                  );
                  if (result != null) {
                    setState(() {
                      _codeController.text = result;
                    });
                  }
                },
              ),
            ),
            textCapitalization: TextCapitalization.characters,
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Annuler'),
        ),
        ElevatedButton(
          onPressed: _isLoading ? null : () async {
            final code = _codeController.text.trim();
            if (code.isEmpty) return;
            setState(() => _isLoading = true);
            try {
              // On récupère d'abord un aperçu de la tontine visée pour que
              // l'utilisateur confirme en connaissance de cause (nom, montant)
              // avant d'envoyer réellement la demande d'adhésion — évite de
              // rejoindre le mauvais groupe sur une simple faute de frappe.
              final preview = await ref.read(apiServiceProvider).previewTontineByCode(code);
              if (context.mounted) {
                final confirmed = await _showJoinConfirmation(context, preview);
                if (confirmed != true) return;
              }

              final result = await ref.read(apiServiceProvider).joinTontine(code);
              Haptics.success();
              if (context.mounted) {
                final router = GoRouter.of(context);
                final messenger = ScaffoldMessenger.of(context);
                Navigator.pop(context);
                ref.invalidate(userTontinesProvider);
                ref.invalidate(tontineListProvider);
                ref.invalidate(myJoinRequestsProvider);
                if (result['status'] == 'MEMBER') {
                  messenger.showSnackBar(const SnackBar(content: Text('Vous faites déjà partie de cette tontine.')));
                  router.goNamed('tontine-detail', pathParameters: {'id': result['tontine_id'] as String});
                } else {
                  messenger.showSnackBar(const SnackBar(
                    content: Text('Demande envoyée. Vous serez prévenu dès que l’administrateur l’aura acceptée.'),
                  ));
                }
              }
            } catch (e) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de rejoindre cette tontine.'))),
                );
              }
            } finally {
              if (mounted) setState(() => _isLoading = false);
            }
          },
          child: _isLoading ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Rejoindre'),
        ),
      ],
    );
  }

  Future<bool?> _showJoinConfirmation(BuildContext context, Map<String, dynamic> preview) {
    final amount = formatMoney(preview['amount_per_member'], preview['currency'] as String?);
    return showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Confirmer l\'adhésion'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Vous allez rejoindre :', style: Theme.of(context).textTheme.bodyMedium),
            const SizedBox(height: 8),
            Text(preview['name'] as String? ?? 'Tontine', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Text('Cotisation : $amount (${frequencyLabel(preview['frequency'] as String?).toLowerCase()})'),
            Text('Membres actuels : ${preview['member_count']}'),
            const SizedBox(height: 12),
            Text(
              'Votre demande sera envoyée à l’administrateur, qui l’acceptera ou la refusera.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Annuler')),
          ElevatedButton(onPressed: () => Navigator.pop(context, true), child: const Text('Envoyer la demande')),
        ],
      ),
    );
  }
}

class QRScannerScreen extends StatelessWidget {
  const QRScannerScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Scanner le code QR')),
      body: MobileScanner(
        onDetect: (capture) {
          final List<Barcode> barcodes = capture.barcodes;
          for (final barcode in barcodes) {
            if (barcode.rawValue != null) {
              Navigator.pop(context, barcode.rawValue);
              break;
            }
          }
        },
      ),
    );
  }
}
