import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../providers/tontine_provider.dart';
import '../../providers/user_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/dates.dart';
import '../../utils/declarations.dart';
import '../../utils/reliability.dart';
import '../../utils/theme.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/ui.dart';

/// Recharge tout ce qui dépend d'un tour après une action.
void refreshCycle(WidgetRef ref, {required String cycleId, required String tontineId}) {
  ref.invalidate(cycleBoardProvider(cycleId));
  ref.invalidate(tontineDetailsProvider(tontineId));
  ref.invalidate(tontineActivityProvider(tontineId));
  ref.invalidate(toReviewProvider);
  ref.invalidate(userTontinesProvider);
}

/// Tour ouvert d'une tontine (en cours ou en retard, pas encore clôturé).
Map<String, dynamic>? openCycleOf(Map<String, dynamic> tontine) {
  for (final cycle in (tontine['cycles'] as List? ?? const [])) {
    final c = Map<String, dynamic>.from(cycle as Map);
    if ((c['status'] == 'ACTIVE' || c['status'] == 'DELAYED') && c['closed_at'] == null) return c;
  }
  return null;
}

void _snack(BuildContext context, String message, {bool error = false}) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text(message), backgroundColor: error ? Theme.of(context).colorScheme.error : null),
  );
}

/// Demande un motif (refus, précision, contestation). Renvoie null si annulé.
Future<String?> askReason(BuildContext context, {required String title, required String hint, required String action}) {
  final controller = TextEditingController();
  final formKey = GlobalKey<FormState>();
  return showDialog<String>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(title),
      content: Form(
        key: formKey,
        child: TextFormField(
          controller: controller,
          autofocus: true,
          maxLength: 500,
          maxLines: 3,
          decoration: InputDecoration(hintText: hint),
          validator: (v) => (v == null || v.trim().length < 3) ? 'Expliquez en quelques mots' : null,
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
        FilledButton(
          onPressed: () {
            if (formKey.currentState!.validate()) Navigator.pop(dialogContext, controller.text.trim());
          },
          child: Text(action),
        ),
      ],
    ),
  );
}

Future<bool> _confirm(BuildContext context, {required String title, required String body, required String action}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')),
        FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: Text(action)),
      ],
    ),
  );
  return ok ?? false;
}

/// Nombre de preuves par déclaration, identique à l'API.
const maxProofs = 3;

/// Photo choisie sur le téléphone, avant envoi.
class PickedProof {
  const PickedProof(this.bytes, this.name);
  final Uint8List bytes;
  final String name;
}

/// Propose galerie ou appareil photo, puis réduit l'image sur le téléphone
/// (l'API la convertit et retire ses métadonnées). Null si annulé.
Future<PickedProof?> pickProofImage(BuildContext context) async {
  final source = await showModalBottomSheet<ImageSource>(
    context: context,
    builder: (sheetContext) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.photo_library_outlined),
            title: const Text('Capture ou photo de la galerie'),
            onTap: () => Navigator.pop(sheetContext, ImageSource.gallery),
          ),
          ListTile(
            leading: const Icon(Icons.photo_camera_outlined),
            title: const Text('Photographier un reçu'),
            onTap: () => Navigator.pop(sheetContext, ImageSource.camera),
          ),
        ],
      ),
    ),
  );
  if (source == null) return null;
  final image = await ImagePicker().pickImage(source: source, maxWidth: 2000, maxHeight: 2000, imageQuality: 85);
  if (image == null) return null;
  return PickedProof(await image.readAsBytes(), image.name);
}

/// Affiche une preuve en plein écran, avec zoom.
void showProofViewer(BuildContext context, String url) {
  Navigator.of(context).push(MaterialPageRoute(
    fullscreenDialog: true,
    builder: (_) => Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white, title: const Text('Preuve')),
      body: Center(
        child: InteractiveViewer(
          maxScale: 5,
          child: Image.network(
            url,
            loadingBuilder: (context, child, progress) =>
                progress == null ? child : const CircularProgressIndicator(color: Colors.white),
            errorBuilder: (context, error, stack) => const Text(
              'Lien expiré : fermez et rouvrez la déclaration.',
              style: TextStyle(color: Colors.white),
            ),
          ),
        ),
      ),
    ),
  ));
}

// ---------------------------------------------------------------------------
// Tableau du tour
// ---------------------------------------------------------------------------

class CycleBoardSection extends ConsumerWidget {
  const CycleBoardSection({super.key, required this.cycleId, required this.tontineId});

  final String cycleId;
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final boardAsync = ref.watch(cycleBoardProvider(cycleId));
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      child: boardAsync.when(
        data: (board) => _Board(board: board, cycleId: cycleId, tontineId: tontineId),
        loading: () => const _BoardSkeleton(),
        error: (e, _) => Card(
          child: ErrorState(
            message: apiErrorMessage(e, fallback: 'Vérifiez votre connexion.'),
            onRetry: () => ref.invalidate(cycleBoardProvider(cycleId)),
          ),
        ),
      ),
    );
  }
}

class _BoardSkeleton extends StatelessWidget {
  const _BoardSkeleton();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        Card(
          child: Padding(
            padding: EdgeInsets.all(16),
            child: Row(
              children: [
                SkeletonBox(width: 72, height: 72, radius: 36),
                SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SkeletonBox(width: 100, height: 12),
                      SizedBox(height: 10),
                      SkeletonBox(width: 140, height: 22),
                      SizedBox(height: 10),
                      SkeletonBox(width: 160, height: 12),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        SkeletonList(count: 3, shrinkWrap: true),
      ],
    );
  }
}

/// Tour en cours : cagnotte, action du moment, versements de chacun.
class _Board extends ConsumerWidget {
  const _Board({required this.board, required this.cycleId, required this.tontineId});

  final Map<String, dynamic> board;
  final String cycleId;
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final colors = context.appColors;
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final summary = Map<String, dynamic>.from(board['summary'] as Map);
    final me = Map<String, dynamic>.from(board['me'] as Map);
    final currency = board['currency'] as String?;
    final contributors = (board['contributors'] as List).cast<Map>().map(Map<String, dynamic>.from).toList();
    final userId = ref.watch(userProfileProvider).value?['id'] as String?;
    final expected = (summary['expected'] as num).toInt();
    final validated = (summary['validated'] as num).toInt();
    final missing = (summary['missing'] as num?)?.toInt() ?? 0;
    final dueAt = parseApiDate(cycle['due_at']);
    final graceUntil = parseApiDate(cycle['grace_until']);
    final now = DateTime.now();
    // En retard seulement s'il manque vraiment un versement après le délai de
    // grâce (l'API marque le tour « DELAYED » même quand tout est payé).
    final late = missing > 0 && graceUntil != null && now.isAfter(graceUntil);
    final isBeneficiary = me['is_beneficiary'] == true;
    final beneficiaryName = (cycle['beneficiary']?['full_name'] as String?) ?? 'Le bénéficiaire';

    // Photos des membres, connues par le détail de la tontine.
    final members = (ref.watch(tontineDetailsProvider(tontineId)).value?['members'] as List? ?? const []).cast<Map>();
    final avatarOf = {for (final m in members) m['user_id']: m['user']?['avatar_key'] as String?};

    // Mon versement d'abord, puis ce qui attend une décision, puis le reste.
    int rank(Map<String, dynamic> c) {
      if (c['user_id'] == userId) return 0;
      return switch (c['declaration']?['status']) {
        'DECLARED' || 'DISPUTED' => 1,
        'NEEDS_INFO' => 2,
        null || 'REFUSED' => 3,
        _ => 4,
      };
    }

    contributors.sort((a, b) => rank(a).compareTo(rank(b)));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                ProgressRing(
                  value: expected == 0 ? 1 : validated / expected,
                  size: 76,
                  stroke: 8,
                  center: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('$validated/$expected', style: theme.textTheme.titleMedium),
                      Text('validés', style: theme.textTheme.labelSmall?.copyWith(color: scheme.onSurfaceVariant)),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Cagnotte du tour ${cycle['number']} sur ${cycle['total']}',
                        style: theme.textTheme.labelMedium?.copyWith(color: scheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 2),
                      Text(formatMoney(board['pot'], currency), style: theme.textTheme.headlineSmall),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 10,
                            backgroundColor: colors.gold,
                            child: Icon(Icons.star_rounded, size: 13, color: scheme.onSecondary),
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              isBeneficiary ? 'Pour vous' : 'Pour $beneficiaryName',
                              style: theme.textTheme.bodyMedium?.copyWith(color: colors.onGoldContainer),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                      if (dueAt != null) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Échéance ${formatDeadline(dueAt, now: now)}, ${formatDayTime(dueAt).split(' à ').last}'
                          '${graceUntil != null && graceUntil.isAfter(dueAt) ? ' · grâce jusqu’au ${formatDayTime(graceUntil)}' : ''}',
                          style: theme.textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                      ],
                      if (late) ...[
                        const SizedBox(height: 6),
                        StatusPill(
                          label: '$missing versement${missing > 1 ? 's' : ''} en retard',
                          tone: StatusTone.danger,
                          icon: Icons.schedule,
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        CycleActionBar(cycleId: cycleId, tontineId: tontineId),
        if (cycle['receipt_confirmed_at'] != null && me['can_close'] != true)
          _Banner(
            icon: Icons.verified,
            text: '${isBeneficiary ? 'Vous avez' : '$beneficiaryName a'} confirmé la réception de la cagnotte. '
                'L’administrateur va clôturer le tour.',
          ),
        SectionHeader(
          'Versements du tour',
          trailing: Text(
            '$validated validé${validated > 1 ? 's' : ''} sur $expected',
            style: theme.textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
          ),
        ),
        Card(
          child: Column(
            children: [
              for (var i = 0; i < contributors.length; i++) ...[
                if (i > 0) const Divider(indent: 64),
                _ContributorTile(
                  contributor: contributors[i],
                  avatarKey: avatarOf[contributors[i]['user_id']],
                  isMe: contributors[i]['user_id'] == userId,
                  currency: currency,
                  onTap: contributors[i]['declaration'] == null
                      ? null
                      : () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => DeclarationSheet(
                              cycleId: cycleId,
                              tontineId: tontineId,
                              contributorId: contributors[i]['user_id'] as String,
                            ),
                          ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = context.appColors;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: colors.goldContainer, borderRadius: BorderRadius.circular(16)),
      child: Row(
        children: [
          Icon(icon, color: colors.onGoldContainer),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: TextStyle(color: colors.onGoldContainer))),
        ],
      ),
    );
  }
}

class _ContributorTile extends StatelessWidget {
  const _ContributorTile({
    required this.contributor,
    required this.avatarKey,
    required this.isMe,
    required this.currency,
    this.onTap,
  });

  final Map<String, dynamic> contributor;
  final String? avatarKey;
  final bool isMe;
  final String? currency;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final declaration = contributor['declaration'] as Map?;
    final style = declarationStatusStyle(declaration?['status'] as String?);
    final fullName = (contributor['full_name'] as String?) ?? 'Membre';
    final byBeneficiary = contributor['validator'] == 'BENEFICIARY';
    final proofs = (declaration?['proof_count'] as num?)?.toInt() ?? 0;
    final reliability = Reliability.fromJson(contributor['reliability']);
    final paidOn = parseApiDate(declaration?['paid_on']);

    final details = <String>[
      if (declaration != null && declaration['status'] != 'REFUSED') ...[
        if (paidOn != null) 'payé le ${formatDayMonthYear(paidOn)}',
        paymentMethodLabel(declaration['method'] as String?).split(' (').first,
        if (proofs > 0) '$proofs preuve${proofs > 1 ? 's' : ''}',
      ] else
        reliability.shortLabel,
      if (byBeneficiary) 'validé par le bénéficiaire',
    ];

    return ListTile(
      onTap: onTap,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      leading: MemberAvatar(userId: contributor['user_id'] as String?, name: fullName, avatarKey: avatarKey),
      title: Text(isMe ? 'Vous' : fullName, style: Theme.of(context).textTheme.titleSmall),
      subtitle: Text(
        details.join(' · '),
        style: Theme.of(context).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
      ),
      trailing: StatusPill(label: style.short, tone: style.tone),
    );
  }
}

// ---------------------------------------------------------------------------
// Action du moment (carte verte en tête du tour)
// ---------------------------------------------------------------------------

/// Ce que l'utilisateur doit faire maintenant dans ce tour : déclarer,
/// compléter, confirmer la réception ou clôturer. Rien si tout est fait.
class CycleActionBar extends ConsumerWidget {
  const CycleActionBar({super.key, required this.cycleId, required this.tontineId});

  final String cycleId;
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final board = ref.watch(cycleBoardProvider(cycleId)).value;
    if (board == null) return const SizedBox.shrink();
    final me = Map<String, dynamic>.from(board['me'] as Map);
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final currency = board['currency'] as String?;
    final userId = ref.watch(userProfileProvider).value?['id'];
    final mine = (board['contributors'] as List).cast<Map>().where((c) => c['user_id'] == userId).firstOrNull;
    final myDeclaration = mine?['declaration'] as Map?;
    final myStatus = myDeclaration?['status'] as String?;
    final beneficiary = (cycle['beneficiary']?['full_name'] as String?) ?? 'le bénéficiaire';
    final dueAt = parseApiDate(cycle['due_at']);
    final pot = formatMoney(board['pot'], currency);

    if (me['can_declare'] == true) {
      final refused = myStatus == 'REFUSED';
      return _ActionCard(
        title: refused ? 'Votre versement a été refusé' : 'À vous de verser ${formatMoney(board['contribution'], currency)}',
        body: refused
            ? (myDeclaration?['review_reason'] as String?) ?? 'Vérifiez le motif, puis déclarez à nouveau.'
            : 'Versez à $beneficiary, puis déclarez avec une capture.'
                '${dueAt != null ? ' Échéance ${formatDeadline(dueAt)}.' : ''}',
        icon: Icons.receipt_long_outlined,
        label: refused ? 'Déclarer à nouveau' : 'Déclarer mon versement',
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => DeclareSheet(cycleId: cycleId, tontineId: tontineId, board: board),
        ),
      );
    }
    if (myStatus == 'NEEDS_INFO') {
      return _ActionCard(
        title: 'Précision demandée',
        body: (myDeclaration?['review_reason'] as String?) ?? 'L’administrateur attend une précision sur votre versement.',
        icon: Icons.help_outline,
        label: 'Compléter ma déclaration',
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => DeclarationSheet(cycleId: cycleId, tontineId: tontineId, contributorId: userId as String),
        ),
      );
    }
    if (me['can_confirm_receipt'] == true) {
      return _ActionCard(
        title: 'Tous les versements sont validés',
        body: 'Vérifiez que vous avez bien reçu $pot au total, puis confirmez.',
        icon: Icons.savings_outlined,
        label: 'Confirmer la réception',
        onPressed: () async {
          final ok = await _confirm(
            context,
            title: 'Confirmer la réception',
            body: 'Confirmez-vous avoir reçu $pot au total ? L’administrateur pourra ensuite clôturer le tour.',
            action: 'Je confirme',
          );
          if (!ok || !context.mounted) return;
          try {
            await ref.read(apiServiceProvider).confirmReceipt(cycleId);
            Haptics.success();
            if (context.mounted) _snack(context, 'Réception confirmée.');
          } catch (e) {
            if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Confirmation impossible.'), error: true);
          }
          if (context.mounted) refreshCycle(ref, cycleId: cycleId, tontineId: tontineId);
        },
      );
    }
    if (me['can_close'] == true) {
      return _ActionCard(
        title: 'Réception confirmée',
        body: 'Clôturez le tour pour lancer le suivant. Cette action est définitive.',
        icon: Icons.flag_outlined,
        label: 'Clôturer le tour',
        onPressed: () async {
          final ok = await _confirm(
            context,
            title: 'Clôturer le tour',
            body: 'Le tour sera archivé et le tour suivant commencera. Cette action est définitive.',
            action: 'Clôturer',
          );
          if (!ok || !context.mounted) return;
          try {
            final result = await ref.read(apiServiceProvider).closeCycle(cycleId);
            Haptics.success();
            if (context.mounted) {
              _snack(context, result['tontine_completed'] == true ? 'Dernier tour clôturé : la tontine est terminée.' : 'Tour clôturé. Le tour suivant commence.');
            }
          } catch (e) {
            if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Clôture impossible.'), error: true);
          }
          if (context.mounted) refreshCycle(ref, cycleId: cycleId, tontineId: tontineId);
        },
      );
    }
    return const SizedBox.shrink();
  }
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({
    required this.title,
    required this.body,
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final String title;
  final String body;
  final IconData icon;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    // Toujours le vert profond de la marque, en clair comme en sombre.
    final background = dark ? scheme.primaryContainer : scheme.primary;
    final foreground = dark ? scheme.onPrimaryContainer : scheme.onPrimary;
    return Card(
      color: background,
      margin: const EdgeInsets.only(top: 6),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: text.titleMedium?.copyWith(color: foreground)),
            const SizedBox(height: 4),
            Text(body, style: text.bodyMedium?.copyWith(color: foreground.withAlpha(215))),
            const SizedBox(height: 14),
            FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: dark ? scheme.primary : scheme.onPrimary,
                foregroundColor: dark ? scheme.onPrimary : scheme.primary,
              ),
              onPressed: () {
                Haptics.tap();
                onPressed();
              },
              icon: Icon(icon),
              label: Text(label),
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Déclarer ou compléter un versement
// ---------------------------------------------------------------------------

class DeclareSheet extends ConsumerStatefulWidget {
  const DeclareSheet({super.key, required this.cycleId, required this.tontineId, required this.board, this.existing});

  final String cycleId;
  final String tontineId;
  final Map<String, dynamic> board;

  /// Déclaration à compléter ; null pour une nouvelle déclaration.
  final Map<String, dynamic>? existing;

  @override
  ConsumerState<DeclareSheet> createState() => _DeclareSheetState();
}

class _DeclareSheetState extends ConsumerState<DeclareSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _reference;
  late final TextEditingController _note;
  late String _method;
  late DateTime _paidOn;
  final List<PickedProof> _picked = [];
  bool _saving = false;

  int get _remainingProofs =>
      maxProofs - ((widget.existing?['proof_count'] as num?)?.toInt() ?? 0) - _picked.length;

  Future<void> _addProof() async {
    final picked = await pickProofImage(context);
    if (picked != null && mounted) setState(() => _picked.add(picked));
  }

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    _reference = TextEditingController(text: e?['reference'] as String? ?? '');
    _note = TextEditingController(text: e?['note'] as String? ?? '');
    _method = e?['method'] as String? ?? 'MOBILE_MONEY';
    _paidOn = parseApiDate(e?['paid_on']) ?? DateTime.now();
  }

  @override
  void dispose() {
    _reference.dispose();
    _note.dispose();
    super.dispose();
  }

  /// Même règle que l'API : pas dans le futur, et au plus 90 jours avant le
  /// début du tour (et non avant aujourd'hui).
  DateTime get _earliestPaidOn {
    final start = parseApiDate((widget.board['cycle'] as Map?)?['start_date']);
    final today = DateTime.now();
    final earliest = (start ?? today).subtract(const Duration(days: 90));
    return DateTime(earliest.year, earliest.month, earliest.day);
  }

  bool _sameDay(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

  Future<void> _pickDate() async {
    final today = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _paidOn.isAfter(today) ? today : (_paidOn.isBefore(_earliestPaidOn) ? _earliestPaidOn : _paidOn),
      firstDate: _earliestPaidOn,
      lastDate: today,
      helpText: 'Date du paiement',
    );
    if (picked != null) setState(() => _paidOn = picked);
  }

  /// Aide adaptée au moyen de paiement choisi.
  String get _referenceHint => switch (_method) {
        'MOBILE_MONEY' => 'Numéro de transaction reçu par SMS',
        'BANK_TRANSFER' => 'Libellé ou référence du virement',
        'CASH' => 'Remis à qui, et où ?',
        _ => 'Tout ce qui aide à retrouver le paiement',
      };

  static String _methodShort(String method) => switch (method) {
        'MOBILE_MONEY' => 'Mobile Money',
        'BANK_TRANSFER' => 'Virement',
        'CASH' => 'Espèces',
        _ => 'Autre',
      };

  static IconData _methodIcon(String method) => switch (method) {
        'MOBILE_MONEY' => Icons.phone_iphone,
        'BANK_TRANSFER' => Icons.account_balance_outlined,
        'CASH' => Icons.payments_outlined,
        _ => Icons.more_horiz,
      };

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    final api = ref.read(apiServiceProvider);
    try {
      final String declarationId;
      if (widget.existing == null) {
        final created = await api.declarePayment(
          cycleId: widget.cycleId,
          method: _method,
          paidOn: isoDate(_paidOn),
          reference: _reference.text.trim(),
          note: _note.text.trim(),
        );
        declarationId = created['id'] as String;
      } else {
        declarationId = widget.existing!['id'] as String;
        await api.updateDeclaration(
          widget.existing!['id'] as String,
          method: _method,
          paidOn: isoDate(_paidOn),
          reference: _reference.text.trim(),
          note: _note.text.trim(),
        );
      }
      // La déclaration est enregistrée ; une photo qui échoue pourra être
      // ajoutée ensuite depuis la fiche de la déclaration.
      var failed = 0;
      for (final proof in _picked) {
        try {
          await api.uploadProof(declarationId, proof.bytes, filename: proof.name);
        } catch (_) {
          failed++;
        }
      }
      if (!mounted) return;
      Haptics.success();
      final messenger = ScaffoldMessenger.of(context);
      refreshCycle(ref, cycleId: widget.cycleId, tontineId: widget.tontineId);
      Navigator.pop(context);
      messenger.showSnackBar(SnackBar(
        content: Text(failed > 0
            ? 'Déclaration enregistrée, mais $failed photo(s) n’ont pas pu être envoyées. Ajoutez-les depuis la déclaration.'
            : widget.existing == null
                ? 'Versement déclaré. Il sera vérifié avant validation.'
                : 'Déclaration mise à jour.'),
      ));
      return;
    } catch (e) {
      if (mounted) _snack(context, apiErrorMessage(e, fallback: 'Déclaration impossible.'), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final colors = context.appColors;
    final board = widget.board;
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final beneficiary = (cycle['beneficiary']?['full_name'] as String?) ?? 'le bénéficiaire';
    final amount = formatMoney(board['contribution'], board['currency'] as String?);
    final dueAt = parseApiDate(cycle['due_at']);
    final today = DateTime.now();
    final yesterday = today.subtract(const Duration(days: 1));
    final isToday = _sameDay(_paidOn, today);
    final isYesterday = _sameDay(_paidOn, yesterday);
    final canPickYesterday = !yesterday.isBefore(_earliestPaidOn);

    Widget label(String text) => Padding(
          padding: const EdgeInsets.only(top: 20, bottom: 8),
          child: Text(text, style: theme.textTheme.titleSmall),
        );

    return Padding(
      padding: EdgeInsets.only(left: 20, right: 20, top: 4, bottom: MediaQuery.of(context).viewInsets.bottom + 20),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(widget.existing == null ? 'Déclarer mon versement' : 'Compléter ma déclaration', style: theme.textTheme.titleLarge),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: colors.goldContainer, borderRadius: BorderRadius.circular(18)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Montant à verser', style: theme.textTheme.labelMedium?.copyWith(color: colors.onGoldContainer)),
                    const SizedBox(height: 2),
                    Text(amount, style: theme.textTheme.headlineSmall?.copyWith(color: colors.onGoldContainer)),
                    const SizedBox(height: 4),
                    Text(
                      'À $beneficiary${dueAt != null ? ', échéance ${formatDeadline(dueAt)}' : ''}. '
                      'Versez par votre moyen habituel : Likelemba ne fait jamais transiter l’argent.',
                      style: theme.textTheme.bodySmall?.copyWith(color: colors.onGoldContainer),
                    ),
                  ],
                ),
              ),
              if (widget.existing?['review_reason'] != null && widget.existing?['status'] == 'NEEDS_INFO') ...[
                const SizedBox(height: 12),
                _Banner(icon: Icons.help_outline, text: 'Précision demandée : ${widget.existing!['review_reason']}'),
              ],
              label('Comment avez-vous payé ?'),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final m in paymentMethods)
                    ChoiceChip(
                      avatar: Icon(_methodIcon(m), size: 18),
                      label: Text(_methodShort(m)),
                      selected: _method == m,
                      showCheckmark: false,
                      onSelected: (_) {
                        Haptics.tap();
                        setState(() => _method = m);
                      },
                    ),
                ],
              ),
              label('Quand ?'),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  ChoiceChip(
                    label: const Text('Aujourd’hui'),
                    selected: isToday,
                    showCheckmark: false,
                    onSelected: (_) => setState(() => _paidOn = today),
                  ),
                  if (canPickYesterday)
                    ChoiceChip(
                      label: const Text('Hier'),
                      selected: isYesterday,
                      showCheckmark: false,
                      onSelected: (_) => setState(() => _paidOn = yesterday),
                    ),
                  ChoiceChip(
                    avatar: const Icon(Icons.event, size: 18),
                    label: Text(isToday || isYesterday ? 'Autre date' : formatDayMonthYear(_paidOn)),
                    selected: !isToday && !isYesterday,
                    showCheckmark: false,
                    onSelected: (_) => _pickDate(),
                  ),
                ],
              ),
              label('Détails'),
              TextFormField(
                controller: _reference,
                maxLength: 100,
                decoration: InputDecoration(
                  labelText: 'Référence (facultatif)',
                  hintText: _referenceHint,
                  prefixIcon: const Icon(Icons.tag),
                ),
              ),
              TextFormField(
                controller: _note,
                maxLength: 500,
                maxLines: 3,
                minLines: 1,
                decoration: const InputDecoration(labelText: 'Message pour l’administrateur (facultatif)', prefixIcon: Icon(Icons.notes)),
              ),
              label('Preuves'),
              Text(
                'Une capture Mobile Money ou la photo d’un reçu accélère la validation. '
                'Elles ne sont visibles que des membres de la tontine ; leur position GPS est effacée.',
                style: theme.textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final (index, proof) in _picked.indexed)
                    _Thumbnail(
                      image: MemoryImage(proof.bytes),
                      onRemove: () => setState(() => _picked.removeAt(index)),
                    ),
                  if (_remainingProofs > 0)
                    _AddThumbnail(onTap: _saving ? null : _addProof),
                ],
              ),
              const SizedBox(height: 24),
              FilledButton.icon(
                onPressed: _saving ? null : _submit,
                icon: _saving
                    ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.send_outlined),
                label: Text(widget.existing == null ? 'Déclarer le versement' : 'Envoyer les précisions'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Détail d'une déclaration : décisions et fil d'échanges
// ---------------------------------------------------------------------------

class DeclarationSheet extends ConsumerStatefulWidget {
  const DeclarationSheet({super.key, required this.cycleId, required this.tontineId, required this.contributorId});

  final String cycleId;
  final String tontineId;
  final String contributorId;

  @override
  ConsumerState<DeclarationSheet> createState() => _DeclarationSheetState();
}

class _DeclarationSheetState extends ConsumerState<DeclarationSheet> {
  final _comment = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) _snack(context, success);
    } catch (e) {
      if (mounted) _snack(context, apiErrorMessage(e, fallback: 'Action impossible.'), error: true);
    } finally {
      if (mounted) {
        refreshCycle(ref, cycleId: widget.cycleId, tontineId: widget.tontineId);
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final board = ref.watch(cycleBoardProvider(widget.cycleId)).value;
    if (board == null) {
      return const SizedBox(height: 200, child: Center(child: CircularProgressIndicator()));
    }
    final contributor = (board['contributors'] as List)
        .cast<Map>()
        .map(Map<String, dynamic>.from)
        .firstWhere((c) => c['user_id'] == widget.contributorId, orElse: () => {});
    final declaration = contributor['declaration'] == null ? null : Map<String, dynamic>.from(contributor['declaration'] as Map);
    if (declaration == null) {
      return const SizedBox(height: 160, child: Center(child: Text('Aucune déclaration pour ce membre.')));
    }

    final theme = Theme.of(context);
    final api = ref.read(apiServiceProvider);
    final me = Map<String, dynamic>.from(board['me'] as Map);
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final userId = ref.watch(userProfileProvider).value?['id'];
    final status = declaration['status'] as String;
    final style = declarationStatusStyle(status);
    final id = declaration['id'] as String;
    final isAuthor = declaration['user_id'] == userId;
    final byBeneficiary = contributor['validator'] == 'BENEFICIARY';
    final isValidator = !isAuthor &&
        ((status == 'DISPUTED' && me['is_admin'] == true) ||
            ((status == 'DECLARED' || status == 'NEEDS_INFO') &&
                (byBeneficiary ? me['is_beneficiary'] == true : me['is_admin'] == true)));
    final canEdit = isAuthor && (status == 'DECLARED' || status == 'NEEDS_INFO');
    final canDispute = me['is_beneficiary'] == true && status == 'VALIDATED' && !byBeneficiary && cycle['receipt_confirmed_at'] == null;
    final canComment = isAuthor || me['is_admin'] == true || me['is_beneficiary'] == true;
    final paidOn = parseApiDate(declaration['paid_on']);
    final reasonLabel = switch (status) {
      'NEEDS_INFO' => 'Précision demandée',
      'REFUSED' => 'Motif du refus',
      'DISPUTED' => 'Motif de la contestation',
      _ => null,
    };

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.8,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, scroll) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
        child: ListView(
          controller: scroll,
          padding: const EdgeInsets.all(20),
          children: [
            Text(contributor['full_name'] as String? ?? 'Membre', style: theme.textTheme.titleLarge),
            const SizedBox(height: 4),
            Row(children: [
              Icon(style.icon, color: style.colorOf(context), size: 18),
              const SizedBox(width: 6),
              Expanded(child: Text(style.label, style: TextStyle(color: style.colorOf(context), fontWeight: FontWeight.w600))),
            ]),
            const SizedBox(height: 16),
            _InfoRow('Montant', formatMoney(declaration['amount'], declaration['currency'] as String?)),
            _InfoRow('Moyen', paymentMethodLabel(declaration['method'] as String?)),
            if (paidOn != null) _InfoRow('Payé le', formatDayMonthYear(paidOn)),
            if ((declaration['reference'] as String?)?.isNotEmpty == true) _InfoRow('Référence', declaration['reference'] as String),
            if (declaration['on_time'] != null)
              _InfoRow('Délai', declaration['on_time'] == true ? 'Dans les temps' : 'Après le délai de grâce'),
            _InfoRow('Validé par', byBeneficiary ? 'Le bénéficiaire du tour' : "L'administrateur"),
            if ((declaration['note'] as String?)?.isNotEmpty == true) ...[
              const SizedBox(height: 8),
              Text('« ${declaration['note']} »', style: theme.textTheme.bodyMedium?.copyWith(fontStyle: FontStyle.italic)),
            ],
            if (reasonLabel != null && declaration['review_reason'] != null) ...[
              const SizedBox(height: 12),
              _Banner(icon: Icons.info_outline, text: '$reasonLabel : ${declaration['review_reason']}'),
            ],
            const SizedBox(height: 16),
            if (isValidator) ...[
              Text(
                'Validez seulement après avoir vérifié le versement (preuve, confirmation du bénéficiaire).',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: 8),
              FilledButton.icon(
                onPressed: _busy ? null : () => _run(() => api.validateDeclaration(id), 'Versement validé.'),
                icon: const Icon(Icons.check),
                label: const Text('Valider le versement'),
              ),
              const SizedBox(height: 8),
              Row(children: [
                if (status == 'DECLARED')
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _busy
                          ? null
                          : () async {
                              final reason = await askReason(context,
                                  title: 'Demander une précision', hint: 'Ex. : quelle référence de transaction ?', action: 'Envoyer');
                              if (reason != null) await _run(() => api.requestDeclarationInfo(id, reason), 'Demande envoyée.');
                            },
                      child: const Text('Demander une précision'),
                    ),
                  ),
                if (status == 'DECLARED') const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
                    onPressed: _busy
                        ? null
                        : () async {
                            final reason = await askReason(context,
                                title: 'Refuser la déclaration', hint: 'Ex. : aucun versement reçu à cette date', action: 'Refuser');
                            if (reason != null) await _run(() => api.refuseDeclaration(id, reason), 'Déclaration refusée.');
                          },
                    child: const Text('Refuser'),
                  ),
                ),
              ]),
            ],
            if (canEdit)
              OutlinedButton.icon(
                onPressed: () {
                  final navigator = Navigator.of(context);
                  navigator.pop();
                  showModalBottomSheet(
                    context: navigator.context,
                    isScrollControlled: true,
                    useSafeArea: true,
                    builder: (_) => DeclareSheet(cycleId: widget.cycleId, tontineId: widget.tontineId, board: board, existing: declaration),
                  );
                },
                icon: const Icon(Icons.edit_outlined),
                label: Text(status == 'NEEDS_INFO' ? 'Répondre et compléter' : 'Modifier ma déclaration'),
              ),
            if (canDispute)
              TextButton.icon(
                style: TextButton.styleFrom(foregroundColor: theme.colorScheme.error),
                onPressed: _busy
                    ? null
                    : () async {
                        final reason = await askReason(context,
                            title: "Je n'ai pas reçu ce versement", hint: 'Expliquez ce qui manque', action: 'Contester');
                        if (reason != null) await _run(() => api.disputeDeclaration(id, reason), "Contestation envoyée à l'administrateur.");
                      },
                icon: const Icon(Icons.report_outlined),
                label: const Text("Je n'ai pas reçu ce versement"),
              ),
            const Divider(height: 32),
            Text('Preuves', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            _ProofGallery(
              declarationId: id,
              editable: canEdit,
              onChanged: () => refreshCycle(ref, cycleId: widget.cycleId, tontineId: widget.tontineId),
            ),
            const Divider(height: 32),
            Text('Échanges', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            _CommentList(declarationId: id),
            if (canComment) ...[
              const SizedBox(height: 8),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _comment,
                    maxLength: 1000,
                    minLines: 1,
                    maxLines: 4,
                    decoration: const InputDecoration(hintText: 'Écrire un message…', counterText: ''),
                  ),
                ),
                IconButton(
                  tooltip: 'Envoyer',
                  icon: const Icon(Icons.send),
                  onPressed: _busy
                      ? null
                      : () async {
                          final body = _comment.text.trim();
                          if (body.isEmpty) return;
                          setState(() => _busy = true);
                          try {
                            await api.addDeclarationComment(id, body);
                            if (!mounted) return;
                            _comment.clear();
                            ref.invalidate(declarationCommentsProvider(id));
                          } catch (e) {
                            if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Message non envoyé.'), error: true);
                          } finally {
                            if (mounted) setState(() => _busy = false);
                          }
                        },
                ),
              ]),
            ],
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 110, child: Text(label, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}

class _CommentList extends ConsumerWidget {
  const _CommentList({required this.declarationId});
  final String declarationId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(userProfileProvider).value?['id'];
    return ref.watch(declarationCommentsProvider(declarationId)).when(
          data: (comments) => comments.isEmpty
              ? Text('Aucun message pour le moment.', style: Theme.of(context).textTheme.bodySmall)
              : Column(
                  children: [
                    for (final c in comments.cast<Map>())
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        title: Text(c['author']?['id'] == userId ? 'Vous' : (c['author']?['full_name'] as String? ?? 'Membre'),
                            style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(c['body'] as String? ?? ''),
                        trailing: Text(
                          formatRelative(parseApiDate(c['created_at']) ?? DateTime.now()),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                  ],
                ),
          loading: () => const Padding(padding: EdgeInsets.all(8), child: LinearProgressIndicator()),
          error: (e, _) => Text(apiErrorMessage(e, fallback: 'Messages indisponibles.')),
        );
  }
}

// ---------------------------------------------------------------------------
// Fil d'activité
// ---------------------------------------------------------------------------

class ActivitySection extends ConsumerWidget {
  const ActivitySection({super.key, required this.tontine});
  final Map<String, dynamic> tontine;

  Map<String, String> _names() => {
        for (final m in (tontine['members'] as List? ?? const []).cast<Map>())
          if (m['user']?['id'] != null) m['user']['id'] as String: (m['user']['full_name'] as String?) ?? 'Membre',
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontineId = tontine['id'] as String;
    final userId = ref.watch(userProfileProvider).value?['id'] as String?;
    final names = _names();
    final eventsAsync = ref.watch(tontineActivityProvider(tontineId));

    Widget tile(Map<String, dynamic> e) => ListTile(
          dense: true,
          leading: const Icon(Icons.circle, size: 10),
          title: Text(activityText(e, names, currentUserId: userId)),
          subtitle: Text(formatRelative(parseApiDate(e['created_at']) ?? DateTime.now())),
        );

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text('Activité', style: Theme.of(context).textTheme.titleMedium)),
              if ((eventsAsync.value?.length ?? 0) > 5)
                TextButton(
                  onPressed: () => showModalBottomSheet(
                    context: context,
                    isScrollControlled: true,
                    useSafeArea: true,
                    builder: (_) => DraggableScrollableSheet(
                      expand: false,
                      initialChildSize: 0.8,
                      builder: (context, scroll) => ListView(
                        controller: scroll,
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        children: [for (final e in eventsAsync.value!.cast<Map>()) tile(Map<String, dynamic>.from(e))],
                      ),
                    ),
                  ),
                  child: const Text('Tout voir'),
                ),
            ],
          ),
          Card(
            child: eventsAsync.when(
              data: (events) => events.isEmpty
                  ? const Padding(padding: EdgeInsets.all(16), child: Text('Aucune activité pour le moment.'))
                  : Column(children: [for (final e in events.take(5).cast<Map>()) tile(Map<String, dynamic>.from(e))]),
              loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
              error: (e, _) => Padding(
                padding: const EdgeInsets.all(16),
                child: Text(apiErrorMessage(e, fallback: 'Activité indisponible.')),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Preuves
// ---------------------------------------------------------------------------

class _Thumbnail extends StatelessWidget {
  const _Thumbnail({required this.image, this.onTap, this.onRemove});
  final ImageProvider image;
  final VoidCallback? onTap;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(8),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Image(
              image: image,
              width: 88,
              height: 88,
              fit: BoxFit.cover,
              semanticLabel: 'Preuve de versement',
              errorBuilder: (context, error, stack) => Container(
                width: 88,
                height: 88,
                color: Theme.of(context).colorScheme.surfaceContainerHighest,
                child: const Icon(Icons.broken_image_outlined),
              ),
            ),
          ),
        ),
        if (onRemove != null)
          Positioned(
            top: -10,
            right: -10,
            child: IconButton.filledTonal(
              tooltip: 'Retirer cette preuve',
              iconSize: 16,
              visualDensity: VisualDensity.compact,
              onPressed: onRemove,
              icon: const Icon(Icons.close),
            ),
          ),
      ],
    );
  }
}

class _AddThumbnail extends StatelessWidget {
  const _AddThumbnail({required this.onTap});
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        width: 88,
        height: 88,
        decoration: BoxDecoration(
          border: Border.all(color: scheme.outline),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.add_a_photo_outlined, color: scheme.primary),
            const SizedBox(height: 4),
            Text('Ajouter', style: TextStyle(color: scheme.primary, fontSize: 12)),
          ],
        ),
      ),
    );
  }
}

/// Preuves d'une déclaration : miniatures, plein écran, ajout et retrait par l'auteur.
class _ProofGallery extends ConsumerStatefulWidget {
  const _ProofGallery({required this.declarationId, required this.editable, required this.onChanged});
  final String declarationId;
  final bool editable;
  final VoidCallback onChanged;

  @override
  ConsumerState<_ProofGallery> createState() => _ProofGalleryState();
}

class _ProofGalleryState extends ConsumerState<_ProofGallery> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action, String errorFallback) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) _snack(context, apiErrorMessage(e, fallback: errorFallback), error: true);
    } finally {
      if (mounted) {
        ref.invalidate(declarationProofsProvider(widget.declarationId));
        widget.onChanged();
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = ref.read(apiServiceProvider);
    return ref.watch(declarationProofsProvider(widget.declarationId)).when(
          data: (proofs) {
            if (proofs.isEmpty && !widget.editable) {
              return Text('Aucune preuve jointe.', style: Theme.of(context).textTheme.bodySmall);
            }
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final p in proofs.cast<Map>())
                  _Thumbnail(
                    image: NetworkImage(p['url'] as String),
                    onTap: () => showProofViewer(context, p['url'] as String),
                    onRemove: widget.editable && !_busy
                        ? () async {
                            final ok = await _confirm(
                              context,
                              title: 'Retirer cette preuve',
                              body: 'La photo sera supprimée définitivement.',
                              action: 'Retirer',
                            );
                            if (ok) await _run(() => api.deleteProof(widget.declarationId, p['id'] as String), 'Suppression impossible.');
                          }
                        : null,
                  ),
                if (widget.editable && proofs.length < maxProofs)
                  _AddThumbnail(
                    onTap: _busy
                        ? null
                        : () async {
                            final picked = await pickProofImage(context);
                            if (picked == null || !mounted) return;
                            await _run(
                              () => api.uploadProof(widget.declarationId, picked.bytes, filename: picked.name),
                              'Envoi de la photo impossible.',
                            );
                          },
                  ),
              ],
            );
          },
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text(apiErrorMessage(e, fallback: 'Preuves indisponibles.')),
        );
  }
}
