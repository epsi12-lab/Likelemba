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
      padding: const EdgeInsets.all(16),
      child: boardAsync.when(
        data: (board) => _BoardCard(board: board, cycleId: cycleId, tontineId: tontineId),
        loading: () => const Card(
          child: Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
        ),
        error: (e, _) => Card(
          child: ListTile(
            leading: const Icon(Icons.error_outline),
            title: const Text('Impossible de charger le tour en cours'),
            subtitle: Text(apiErrorMessage(e, fallback: 'Vérifiez votre connexion.')),
            trailing: TextButton(
              onPressed: () => ref.invalidate(cycleBoardProvider(cycleId)),
              child: const Text('Réessayer'),
            ),
          ),
        ),
      ),
    );
  }
}

class _BoardCard extends ConsumerWidget {
  const _BoardCard({required this.board, required this.cycleId, required this.tontineId});

  final Map<String, dynamic> board;
  final String cycleId;
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final summary = Map<String, dynamic>.from(board['summary'] as Map);
    final me = Map<String, dynamic>.from(board['me'] as Map);
    final currency = board['currency'] as String?;
    final contributors = (board['contributors'] as List).cast<Map>().map(Map<String, dynamic>.from).toList();
    final userId = ref.watch(userProfileProvider).value?['id'] as String?;
    final expected = (summary['expected'] as num).toInt();
    final validated = (summary['validated'] as num).toInt();
    final dueAt = parseApiDate(cycle['due_at']);
    final graceUntil = parseApiDate(cycle['grace_until']);
    final isLate = cycle['status'] == 'DELAYED';
    final beneficiaryName = me['is_beneficiary'] == true ? 'Vous' : (cycle['beneficiary']?['full_name'] ?? 'Bénéficiaire');

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text('Tour ${cycle['number']} sur ${cycle['total']}', style: theme.textTheme.titleMedium)),
                if (isLate)
                  Chip(
                    label: const Text('En retard'),
                    visualDensity: VisualDensity.compact,
                    backgroundColor: theme.colorScheme.errorContainer,
                    labelStyle: TextStyle(color: theme.colorScheme.onErrorContainer),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              me['is_beneficiary'] == true ? 'Vous recevez la cagnotte de ce tour' : '$beneficiaryName reçoit la cagnotte de ce tour',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(formatMoney(board['pot'], currency), style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    '${formatMoney(board['contribution'], currency)} × $expected',
                    style: theme.textTheme.bodySmall,
                  ),
                ),
              ],
            ),
            if (dueAt != null) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  Icon(Icons.event, size: 16, color: theme.colorScheme.onSurfaceVariant),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      'Échéance le ${formatDayTime(dueAt)}'
                      '${graceUntil != null && graceUntil.isAfter(dueAt) ? ', délai de grâce jusqu’au ${formatDayTime(graceUntil)}' : ''}',
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 16),
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: LinearProgressIndicator(
                value: expected == 0 ? 1 : validated / expected,
                minHeight: 8,
                semanticsLabel: 'Versements validés',
                semanticsValue: '$validated sur $expected',
              ),
            ),
            const SizedBox(height: 6),
            Text('$validated versement${validated > 1 ? 's' : ''} validé${validated > 1 ? 's' : ''} sur $expected', style: theme.textTheme.bodySmall),
            if (cycle['receipt_confirmed_at'] != null) ...[
              const SizedBox(height: 12),
              _Banner(
                icon: Icons.verified,
                text: me['is_admin'] == true
                    ? 'Le bénéficiaire a confirmé la réception. Vous pouvez clôturer le tour.'
                    : 'Le bénéficiaire a confirmé la réception de la cagnotte.',
              ),
            ],
            const Divider(height: 24),
            for (final c in contributors)
              _ContributorTile(
                contributor: c,
                isMe: c['user_id'] == userId,
                currency: currency,
                onTap: c['declaration'] == null
                    ? null
                    : () => showModalBottomSheet(
                          context: context,
                          isScrollControlled: true,
                          useSafeArea: true,
                          builder: (_) => DeclarationSheet(
                            cycleId: cycleId,
                            tontineId: tontineId,
                            contributorId: c['user_id'] as String,
                          ),
                        ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: scheme.secondaryContainer, borderRadius: BorderRadius.circular(8)),
      child: Row(
        children: [
          Icon(icon, color: scheme.onSecondaryContainer),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(color: scheme.onSecondaryContainer))),
        ],
      ),
    );
  }
}

class _ContributorTile extends StatelessWidget {
  const _ContributorTile({required this.contributor, required this.isMe, required this.currency, this.onTap});

  final Map<String, dynamic> contributor;
  final bool isMe;
  final String? currency;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final declaration = contributor['declaration'] as Map?;
    final style = declarationStatusStyle(declaration?['status'] as String?);
    final name = '${contributor['full_name'] ?? 'Membre'}${isMe ? ' (vous)' : ''}';
    final byBeneficiary = contributor['validator'] == 'BENEFICIARY';
    final proofs = (declaration?['proof_count'] as num?)?.toInt() ?? 0;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      onTap: onTap,
      leading: Icon(style.icon, color: style.colorOf(context)),
      title: Text(name),
      subtitle: Text(
        byBeneficiary ? '${style.label} · validé par le bénéficiaire' : style.label,
        style: TextStyle(color: style.colorOf(context)),
      ),
      trailing: onTap == null
          ? null
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (proofs > 0) ...[
                  Icon(Icons.attach_file, size: 16, semanticLabel: '$proofs preuve(s)'),
                  Text('$proofs'),
                ],
                const Icon(Icons.chevron_right),
              ],
            ),
    );
  }
}

// ---------------------------------------------------------------------------
// Actions principales du tour (barre du bas)
// ---------------------------------------------------------------------------

class CycleActionBar extends ConsumerWidget {
  const CycleActionBar({super.key, required this.cycleId, required this.tontineId});

  final String cycleId;
  final String tontineId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final board = ref.watch(cycleBoardProvider(cycleId)).value;
    if (board == null) return const SizedBox.shrink();
    final me = Map<String, dynamic>.from(board['me'] as Map);
    final summary = Map<String, dynamic>.from(board['summary'] as Map);
    final currency = board['currency'] as String?;
    final userId = ref.watch(userProfileProvider).value?['id'];
    final mine = (board['contributors'] as List).cast<Map>().where((c) => c['user_id'] == userId).firstOrNull;
    final myStatus = mine?['declaration']?['status'] as String?;

    if (me['can_declare'] == true) {
      return FilledButton.icon(
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => DeclareSheet(cycleId: cycleId, tontineId: tontineId, board: board),
        ),
        icon: const Icon(Icons.task_alt),
        label: Text(myStatus == 'REFUSED' ? 'Déclarer à nouveau mon versement' : 'Déclarer mon versement'),
      );
    }
    if (me['can_confirm_receipt'] == true) {
      return FilledButton.icon(
        onPressed: () async {
          final ok = await _confirm(
            context,
            title: 'Confirmer la réception',
            body: 'Confirmez-vous avoir reçu ${formatMoney(board['pot'], currency)} au total ? '
                "L'administrateur pourra ensuite clôturer le tour.",
            action: 'Je confirme',
          );
          if (!ok || !context.mounted) return;
          try {
            await ref.read(apiServiceProvider).confirmReceipt(cycleId);
            if (context.mounted) _snack(context, 'Réception confirmée.');
          } catch (e) {
            if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Confirmation impossible.'), error: true);
          }
          if (context.mounted) refreshCycle(ref, cycleId: cycleId, tontineId: tontineId);
        },
        icon: const Icon(Icons.inventory_2_outlined),
        label: const Text('Confirmer la réception'),
      );
    }
    if (me['can_close'] == true) {
      return FilledButton.icon(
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
            if (context.mounted) {
              _snack(context, result['tontine_completed'] == true ? 'Dernier tour clôturé : la tontine est terminée.' : 'Tour clôturé. Le tour suivant commence.');
            }
          } catch (e) {
            if (context.mounted) _snack(context, apiErrorMessage(e, fallback: 'Clôture impossible.'), error: true);
          }
          if (context.mounted) refreshCycle(ref, cycleId: cycleId, tontineId: tontineId);
        },
        icon: const Icon(Icons.flag_outlined),
        label: const Text('Clôturer le tour'),
      );
    }

    final String message;
    if (me['is_beneficiary'] == true) {
      message = '${summary['validated']} versement(s) validé(s) sur ${summary['expected']}';
    } else if (myStatus != null) {
      message = 'Votre versement : ${declarationStatusStyle(myStatus).label.toLowerCase()}';
    } else {
      message = 'En attente des versements';
    }
    return Text(message, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium);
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

  Future<void> _pickDate() async {
    final today = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _paidOn.isAfter(today) ? today : _paidOn,
      firstDate: today.subtract(const Duration(days: 90)),
      lastDate: today,
      helpText: 'Date du paiement',
    );
    if (picked != null) setState(() => _paidOn = picked);
  }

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
    final board = widget.board;
    final cycle = Map<String, dynamic>.from(board['cycle'] as Map);
    final beneficiary = cycle['beneficiary']?['full_name'] ?? 'le bénéficiaire';
    final amount = formatMoney(board['contribution'], board['currency'] as String?);

    return Padding(
      padding: EdgeInsets.only(left: 20, right: 20, top: 20, bottom: MediaQuery.of(context).viewInsets.bottom + 20),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(widget.existing == null ? 'Déclarer mon versement' : 'Compléter ma déclaration', style: theme.textTheme.titleLarge),
              const SizedBox(height: 8),
              Text(
                'Versez $amount à $beneficiary par votre moyen habituel, puis déclarez-le ici. '
                "Likelemba ne fait jamais transiter l'argent.",
                style: theme.textTheme.bodyMedium,
              ),
              if (widget.existing?['review_reason'] != null && widget.existing?['status'] == 'NEEDS_INFO') ...[
                const SizedBox(height: 12),
                _Banner(icon: Icons.help_outline, text: 'Précision demandée : ${widget.existing!['review_reason']}'),
              ],
              const SizedBox(height: 20),
              DropdownButtonFormField<String>(
                initialValue: _method,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Moyen de paiement', prefixIcon: Icon(Icons.account_balance_wallet_outlined)),
                items: [for (final m in paymentMethods) DropdownMenuItem(value: m, child: Text(paymentMethodLabel(m)))],
                onChanged: (v) => setState(() => _method = v ?? _method),
              ),
              const SizedBox(height: 16),
              InkWell(
                onTap: _pickDate,
                borderRadius: BorderRadius.circular(8),
                child: InputDecorator(
                  decoration: const InputDecoration(labelText: 'Date du paiement', prefixIcon: Icon(Icons.event)),
                  child: Text(formatDayMonthYear(_paidOn)),
                ),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _reference,
                maxLength: 100,
                decoration: const InputDecoration(
                  labelText: 'Référence (facultatif)',
                  hintText: 'Numéro de transaction, libellé du virement…',
                  prefixIcon: Icon(Icons.tag),
                ),
              ),
              TextFormField(
                controller: _note,
                maxLength: 500,
                maxLines: 3,
                minLines: 1,
                decoration: const InputDecoration(labelText: 'Message (facultatif)', prefixIcon: Icon(Icons.notes)),
              ),
              const SizedBox(height: 8),
              Text('Preuves (facultatif)', style: theme.textTheme.titleSmall),
              const SizedBox(height: 4),
              Text(
                'Capture Mobile Money, reçu de virement… Visibles par les membres de la tontine.',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: 8),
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
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _saving ? null : _submit,
                child: _saving
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : Text(widget.existing == null ? 'Déclarer le versement' : 'Envoyer'),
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
