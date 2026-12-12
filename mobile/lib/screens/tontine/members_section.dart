import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../providers/tontine_provider.dart';
import '../../providers/user_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/reliability.dart';
import '../../widgets/member_avatar.dart';
import '../../utils/theme.dart';
import 'cycle_board.dart' show askReason;
import '../../utils/declarations.dart';
import '../../widgets/ui.dart';

void _snack(BuildContext context, String message, {bool error = false}) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text(message), backgroundColor: error ? Theme.of(context).colorScheme.error : null),
  );
}

void _refresh(WidgetRef ref, String tontineId) {
  ref.invalidate(tontineSwapsProvider(tontineId));
  ref.invalidate(tontineDetailsProvider(tontineId));
  ref.invalidate(tontineActivityProvider(tontineId));
}

// ---------------------------------------------------------------------------
// Membres, dans l'ordre de passage
// ---------------------------------------------------------------------------

class MembersSection extends ConsumerWidget {
  const MembersSection({super.key, required this.tontine, required this.onRemoveMember});

  final Map<String, dynamic> tontine;

  /// Retrait d'un membre par l'administrateur (dialogue de l'écran parent).
  final void Function(String userId, String name) onRemoveMember;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontineId = tontine['id'] as String;
    final me = ref.watch(userProfileProvider).value?['id'] as String?;
    final isAdmin = tontine['creator_id'] == me;
    final members = (tontine['members'] as List? ?? const []).cast<Map>().map(Map<String, dynamic>.from).toList();
    final rotation = rotationOf(tontine);
    final turnOf = {for (final t in rotation) t.userId: t};
    final swaps = ref.watch(tontineSwapsProvider(tontineId)).value ?? const [];
    final openSwaps = swaps.cast<Map>().where((s) => openSwapStatuses.contains(s['status'])).toList();

    // Ordre de passage d'abord ; les membres hors rotation à la fin.
    int rank(Map<String, dynamic> m) {
      final index = rotation.indexWhere((t) => t.userId == m['user_id']);
      return index < 0 ? 1 << 20 : index;
    }

    members.sort((a, b) => rank(a).compareTo(rank(b)));

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Ordre de passage (${members.length} membres)', style: Theme.of(context).textTheme.titleMedium),
          if (tontine['selection_method'] == 'FIXED' && tontine['status'] != 'COMPLETED')
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                'L’administrateur passe en dernier. Deux membres peuvent échanger leurs tours avant qu’ils commencent.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
          // Même règle que l'API : ordre fixe, avant le démarrage, au moins deux autres membres.
          if (isAdmin &&
              tontine['selection_method'] == 'FIXED' &&
              tontine['status'] == 'PENDING' &&
              members.where((m) => m['role'] != 'ADMIN').length >= 2)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                icon: const Icon(Icons.swap_vert),
                label: const Text('Organiser l’ordre'),
                onPressed: () async {
                  final saved = await Navigator.push<bool>(
                    context,
                    MaterialPageRoute(
                      fullscreenDialog: true,
                      builder: (_) => OrderEditorScreen(tontineId: tontineId, members: members),
                    ),
                  );
                  if (saved == true && context.mounted) {
                    Haptics.success();
                    _snack(context, 'Ordre de passage enregistré.');
                    _refresh(ref, tontineId);
                  }
                },
              ),
            ),
          const SizedBox(height: 12),
          for (final m in members)
            _MemberCard(
              membership: m,
              turn: turnOf[m['user_id']],
              isMe: m['user_id'] == me,
              // Même règle que l'API : retrait possible tant qu'aucun tour n'est clôturé.
              canRemove: isAdmin && m['role'] != 'ADMIN' && !rotation.any((t) => t.status == 'DONE'),
              canSwap: canProposeSwap(tontine: tontine, me: me, otherMembership: m, openSwaps: openSwaps),
              onRemove: () => onRemoveMember(m['user_id'] as String, (m['user']?['full_name'] as String?) ?? 'ce membre'),
              onSwap: () => _proposeSwap(context, ref, tontineId, m),
              // Même règle que l'API : tant que la tontine est en attente ou en cours.
              onTransferAdmin: isAdmin && m['user_id'] != me && const ['PENDING', 'ACTIVE'].contains(tontine['status'])
                  ? () => _transferAdmin(context, ref, tontine, m)
                  : null,
            ),
        ],
      ),
    );
  }

  Future<void> _transferAdmin(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine, Map<String, dynamic> other) async {
    final done = await showDialog<bool>(
      context: context,
      builder: (_) => TransferAdminDialog(tontine: tontine, member: other),
    );
    if (done != true || !context.mounted) return;
    Haptics.success();
    _snack(context, '${(other['user']?['full_name'] as String?) ?? 'Ce membre'} administre désormais la tontine.');
    _refresh(ref, tontine['id'] as String);
    ref.invalidate(userTontinesProvider);
  }

  Future<void> _proposeSwap(BuildContext context, WidgetRef ref, String tontineId, Map<String, dynamic> other) async {
    final name = (other['user']?['full_name'] as String?) ?? 'ce membre';
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Échanger mon tour avec $name'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('$name devra accepter, puis l’administrateur approuver. Vos deux tours seront alors inversés.'),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              maxLength: 500,
              maxLines: 3,
              minLines: 1,
              decoration: const InputDecoration(labelText: 'Message (facultatif)', hintText: 'Ex. : mariage en juin'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Envoyer la demande')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    try {
      await ref.read(apiServiceProvider).requestSwap(tontineId, other['user_id'] as String, message: controller.text.trim());
      if (context.mounted) _snack(context, 'Demande envoyée à $name.');
    } catch (e) {
      if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Demande impossible.'), error: true);
    }
    if (context.mounted) _refresh(ref, tontineId);
  }
}

class _MemberCard extends StatelessWidget {
  const _MemberCard({
    required this.membership,
    required this.turn,
    required this.isMe,
    required this.canRemove,
    required this.canSwap,
    required this.onRemove,
    required this.onSwap,
    this.onTransferAdmin,
  });

  final Map<String, dynamic> membership;
  final Turn? turn;
  final bool isMe;
  final bool canRemove;
  final bool canSwap;
  final VoidCallback onRemove;
  final VoidCallback onSwap;

  /// Proposé à l'administrateur sur la fiche des autres membres.
  final VoidCallback? onTransferAdmin;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final user = membership['user'] as Map?;
    final name = (user?['full_name'] as String?) ?? 'Membre';
    final isAdmin = membership['role'] == 'ADMIN';
    final reliability = Reliability.fromJson(user?['reliability']);
    final current = turn?.status == 'CURRENT';

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      color: current ? scheme.secondaryContainer : null,
      child: ListTile(
        leading: MemberAvatar(
          userId: user?['id'] as String?,
          name: name,
          avatarKey: user?['avatar_key'] as String?,
          backgroundColor: isAdmin ? context.appColors.goldContainer : null,
          foregroundColor: isAdmin ? context.appColors.onGoldContainer : null,
        ),
        title: Row(
          children: [
            Flexible(child: Text(isMe ? '$name (vous)' : name, overflow: TextOverflow.ellipsis)),
            if (isAdmin) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: context.appColors.gold, borderRadius: BorderRadius.circular(12)),
                child: Text('Admin', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: scheme.onSecondary)),
              ),
            ],
          ],
        ),
        subtitle: Text.rich(
          TextSpan(children: [
            TextSpan(text: turn?.label ?? 'Hors rotation'),
            const TextSpan(text: ' · '),
            TextSpan(text: reliability.shortLabel, style: TextStyle(color: reliability.color(context))),
          ]),
        ),
        onTap: () => _showMember(context, name, reliability),
        trailing: canRemove
            ? IconButton(
                tooltip: 'Retirer $name',
                icon: Icon(Icons.person_remove, color: scheme.error, size: 20),
                onPressed: onRemove,
              )
            : canSwap
                ? IconButton(
                    tooltip: 'Proposer un échange de tours',
                    icon: const Icon(Icons.swap_vert),
                    onPressed: onSwap,
                  )
                : null,
      ),
    );
  }

  void _showMember(BuildContext context, String name, Reliability reliability) {
    final transfer = onTransferAdmin;
    showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(name),
        content: Text(
          '${reliability.label}.\n\n'
          'Compte la date de paiement déclarée de chacun des 12 derniers versements validés, '
          'comparée à la fin du délai de grâce. Un versement refusé ne compte pas.',
        ),
        actions: [
          if (transfer != null)
            TextButton.icon(
              icon: const Icon(Icons.admin_panel_settings_outlined),
              label: const Text('Confier l’administration'),
              onPressed: () {
                Navigator.pop(dialogContext);
                transfer();
              },
            ),
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Fermer')),
        ],
      ),
    );
  }
}

/// Confirmation de la transmission du rôle d'administrateur, par le PIN.
/// Renvoie true une fois le rôle transmis.
class TransferAdminDialog extends ConsumerStatefulWidget {
  const TransferAdminDialog({super.key, required this.tontine, required this.member});
  final Map<String, dynamic> tontine;
  final Map<String, dynamic> member;

  @override
  ConsumerState<TransferAdminDialog> createState() => _TransferAdminDialogState();
}

class _TransferAdminDialogState extends ConsumerState<TransferAdminDialog> {
  final _pin = TextEditingController();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    if (_pin.text.length < 4) {
      setState(() => _error = 'Saisissez votre code PIN');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(apiServiceProvider).transferAdmin(
            widget.tontine['id'] as String,
            widget.member['user_id'] as String,
            pin: _pin.text,
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = apiErrorMessage(e, fallback: 'La transmission a échoué. Réessayez.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = (widget.member['user']?['full_name'] as String?) ?? 'ce membre';
    final fixed = widget.tontine['selection_method'] == 'FIXED';
    return AlertDialog(
      title: const Text('Confier l’administration'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '$name validera désormais les versements, acceptera les nouveaux membres et approuvera les échanges de tours. '
              'Vous resterez membre de la tontine, sans pouvoir revenir en arrière vous-même.',
            ),
            if (fixed) ...[
              const SizedBox(height: 8),
              Text(
                'L’administrateur passe en dernier : $name prend donc votre tour et vous reprenez le sien. '
                'Les autres membres gardent leur place.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
            const SizedBox(height: 16),
            TextField(
              controller: _pin,
              obscureText: true,
              autofocus: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(labelText: 'Code PIN pour confirmer', errorText: _error, errorMaxLines: 4),
              onSubmitted: (_) => _saving ? null : _confirm(),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: _saving ? null : () => Navigator.pop(context, false), child: const Text('Annuler')),
        FilledButton(
          onPressed: _saving ? null : _confirm,
          child: _saving
              ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Confier'),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// Demandes d'échange en cours
// ---------------------------------------------------------------------------

class SwapsSection extends ConsumerWidget {
  const SwapsSection({super.key, required this.tontine});
  final Map<String, dynamic> tontine;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontineId = tontine['id'] as String;
    final me = ref.watch(userProfileProvider).value?['id'] as String?;
    final isAdmin = tontine['creator_id'] == me;
    final open = (ref.watch(tontineSwapsProvider(tontineId)).value ?? const [])
        .cast<Map>()
        .where((s) => openSwapStatuses.contains(s['status']))
        .toList();
    if (open.isEmpty) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Échanges de tours en cours', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          for (final s in open) _SwapCard(swap: Map<String, dynamic>.from(s), me: me, isAdmin: isAdmin, tontineId: tontineId),
        ],
      ),
    );
  }
}

class _SwapCard extends ConsumerStatefulWidget {
  const _SwapCard({required this.swap, required this.me, required this.isAdmin, required this.tontineId});
  final Map<String, dynamic> swap;
  final String? me;
  final bool isAdmin;
  final String tontineId;

  @override
  ConsumerState<_SwapCard> createState() => _SwapCardState();
}

class _SwapCardState extends ConsumerState<_SwapCard> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) _snack(context, success);
    } catch (e) {
      if (mounted) _snack(context, apiErrorMessage(e, fallback: 'Action impossible.'), error: true);
    } finally {
      if (mounted) {
        _refresh(ref, widget.tontineId);
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = ref.read(apiServiceProvider);
    final s = widget.swap;
    final id = s['id'] as String;
    final requester = s['requester'] as Map? ?? const {};
    final target = s['target'] as Map? ?? const {};
    String who(Map person) => person['id'] == widget.me ? 'vous' : (person['full_name'] as String? ?? 'un membre');
    final waitingTarget = s['status'] == 'PENDING_TARGET';
    final iAmTarget = target['id'] == widget.me;
    final iAmRequester = requester['id'] == widget.me;

    final actions = <Widget>[
      if (waitingTarget && iAmTarget) ...[
        TextButton(
          onPressed: _busy
              ? null
              : () async {
                  final reason = await askReason(context, title: 'Refuser l’échange', hint: 'Ex. : je préfère garder mon tour', action: 'Refuser');
                  if (reason != null) await _run(() => api.declineSwap(id, reason: reason), 'Échange refusé.');
                },
          child: const Text('Refuser'),
        ),
        FilledButton(
          onPressed: _busy ? null : () => _run(() => api.acceptSwap(id), "Accepté. L'administrateur doit maintenant approuver."),
          child: const Text('Accepter'),
        ),
      ],
      if (!waitingTarget && widget.isAdmin) ...[
        TextButton(
          onPressed: _busy
              ? null
              : () async {
                  final reason = await askReason(context, title: 'Refuser l’échange', hint: 'Motif communiqué aux deux membres', action: 'Refuser');
                  if (reason != null) await _run(() => api.rejectSwap(id, reason), 'Échange refusé.');
                },
          child: const Text('Refuser'),
        ),
        FilledButton(
          onPressed: _busy ? null : () => _run(() => api.approveSwap(id), 'Échange approuvé : les tours sont inversés.'),
          child: const Text('Approuver'),
        ),
      ],
      if (iAmRequester)
        TextButton(
          onPressed: _busy ? null : () => _run(() => api.cancelSwap(id), 'Demande annulée.'),
          child: const Text('Annuler ma demande'),
        ),
    ];

    final message = (s['message'] as String?)?.trim();
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              const Icon(Icons.swap_vert),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  iAmRequester
                      ? 'Vous proposez d’échanger votre tour avec ${who(target)}'
                      : '${who(requester)} propose d’échanger son tour avec ${who(target)}',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ]),
            const SizedBox(height: 4),
            Text(
              waitingTarget ? 'En attente de l’accord de ${who(target)}' : 'Accepté, en attente de l’administrateur',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            if (message != null && message.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text('« $message »', style: const TextStyle(fontStyle: FontStyle.italic)),
            ],
            if (actions.isNotEmpty)
              Align(
                alignment: Alignment.centerRight,
                child: Wrap(spacing: 8, children: actions),
              ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Demandes d'adhésion (administrateur, avant le démarrage)
// ---------------------------------------------------------------------------

/// Personnes qui ont saisi le code et attendent l'accord de l'administrateur.
class JoinRequestsSection extends ConsumerWidget {
  const JoinRequestsSection({super.key, required this.tontineId});

  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requests = ref.watch(joinRequestsProvider(tontineId)).value ?? const [];
    if (requests.isEmpty) return const SizedBox.shrink();
    final text = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;

    Future<void> decide(Map request, bool accept) async {
      final name = (request['user']?['full_name'] as String?) ?? 'Cette personne';
      try {
        await ref.read(apiServiceProvider).decideJoinRequest(request['id'] as String, accept: accept);
        Haptics.success();
        if (context.mounted) _snack(context, accept ? '$name fait maintenant partie de la tontine.' : 'Demande de $name refusée.');
      } catch (e) {
        if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Action impossible.'), error: true);
      }
      ref.invalidate(joinRequestsProvider(tontineId));
      ref.invalidate(tontineDetailsProvider(tontineId));
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SectionHeader(
            'Demandes d’adhésion',
            padding: const EdgeInsets.fromLTRB(4, 8, 4, 4),
            trailing: StatusPill(label: '${requests.length}', tone: StatusTone.info),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
            child: Text(
              'Acceptez seulement les personnes que vous connaissez : le code a pu circuler.',
              style: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
            ),
          ),
          for (final r in requests.cast<Map>())
            Card(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        MemberAvatar(
                          userId: r['user']?['id'] as String?,
                          name: (r['user']?['full_name'] as String?) ?? 'Membre',
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text((r['user']?['full_name'] as String?) ?? 'Membre', style: text.titleSmall),
                              Text(
                                Reliability.fromJson(r['user']?['reliability']).label,
                                style: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        TextButton(
                          style: TextButton.styleFrom(foregroundColor: scheme.error),
                          onPressed: () => decide(r, false),
                          child: const Text('Refuser'),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(
                          onPressed: () => decide(r, true),
                          child: const Text('Accepter'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Organisation de l'ordre fixe par l'administrateur, avant le démarrage
// ---------------------------------------------------------------------------

class OrderEditorScreen extends ConsumerStatefulWidget {
  const OrderEditorScreen({super.key, required this.tontineId, required this.members});

  final String tontineId;

  /// Membres dans l'ordre de passage actuel.
  final List<Map<String, dynamic>> members;

  @override
  ConsumerState<OrderEditorScreen> createState() => _OrderEditorScreenState();
}

class _OrderEditorScreenState extends ConsumerState<OrderEditorScreen> {
  late final List<Map<String, dynamic>> _order =
      widget.members.where((m) => m['role'] != 'ADMIN').toList();
  late final Map<String, dynamic>? _admin =
      widget.members.where((m) => m['role'] == 'ADMIN').firstOrNull;
  bool _saving = false;
  bool _changed = false;

  String _name(Map<String, dynamic> m) => (m['user']?['full_name'] as String?) ?? 'Membre';

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(apiServiceProvider).setOrder(
            widget.tontineId,
            [for (final m in _order) m['user_id'] as String],
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      _snack(context, apiErrorMessage(e, fallback: 'Ordre non enregistré.'), error: true);
    }
  }

  Widget _tile(BuildContext context, Map<String, dynamic> m, int turn, {Widget? trailing, Key? key}) {
    final user = m['user'] as Map?;
    return ListTile(
      key: key,
      leading: MemberAvatar(
        userId: user?['id'] as String?,
        name: _name(m),
        avatarKey: user?['avatar_key'] as String?,
      ),
      title: Text(_name(m)),
      subtitle: Text('Tour $turn'),
      trailing: trailing,
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final admin = _admin;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Ordre de passage'),
        actions: [
          TextButton(
            onPressed: _saving || !_changed ? null : _save,
            style: TextButton.styleFrom(foregroundColor: theme.appBarTheme.foregroundColor),
            child: _saving
                ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Enregistrer'),
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: Text(
              'Faites glisser les membres dans l’ordre convenu avec le groupe. '
              'Vous passez en dernier : celui qui organise reçoit après tout le monde.',
              style: theme.textTheme.bodyMedium,
            ),
          ),
          Expanded(
            child: ReorderableListView.builder(
              buildDefaultDragHandles: false,
              itemCount: _order.length,
              onReorder: (from, to) {
                Haptics.tap();
                setState(() {
                  if (to > from) to -= 1;
                  _order.insert(to, _order.removeAt(from));
                  _changed = true;
                });
              },
              itemBuilder: (context, index) => _tile(
                context,
                _order[index],
                index + 1,
                key: ValueKey(_order[index]['user_id']),
                trailing: ReorderableDragStartListener(index: index, child: const Icon(Icons.drag_handle)),
              ),
              footer: admin == null
                  ? null
                  : Opacity(
                      opacity: 0.7,
                      child: _tile(
                        context,
                        admin,
                        _order.length + 1,
                        trailing: const Tooltip(message: 'L’administrateur passe en dernier', child: Icon(Icons.lock_outline)),
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
