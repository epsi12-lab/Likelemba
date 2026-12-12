import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../providers/user_provider.dart';
import '../../providers/tontine_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import 'cycle_board.dart';
import 'members_section.dart';
import 'tontine_statement.dart';
import 'seasons_section.dart';
import '../../utils/reliability.dart';
import '../../widgets/member_avatar.dart';
import '../../utils/links.dart';
import '../../utils/tontine_settings.dart';
import '../../utils/theme.dart';
import '../../utils/declarations.dart';
import '../../widgets/ui.dart';

class TontineDetailScreen extends ConsumerWidget {
  final String tontineId;

  const TontineDetailScreen({super.key, required this.tontineId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontineAsync = ref.watch(tontineDetailsProvider(tontineId));
    final userProfile = ref.watch(userProfileProvider).value;

    return Scaffold(
      appBar: AppBar(
        title: tontineAsync.when(
          data: (tontine) => Text(tontine['name'] as String),
          loading: () => const SkeletonBox(width: 140, height: 18),
          error: (_, __) => const Text('Tontine'),
        ),
        actions: [
          tontineAsync.when(
            data: (tontine) {
              final isCreator = tontine['creator_id'] == userProfile?['id'];
              return IconButton(
                tooltip: 'Réglages et invitation',
                icon: const Icon(Icons.more_horiz),
                onPressed: () {
                  showModalBottomSheet(
                    context: context,
                    // Les dialogues ouverts depuis la feuille s'appuient sur cet
                    // écran, qui reste ouvert : la feuille, elle, est déjà fermée.
                    builder: (_) => TontineSettingsSheet(
                      tontine: tontine,
                      isCreator: isCreator,
                      host: context,
                      hostRef: ref,
                    ),
                  );
                },
              );
            },
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
          ),
        ],
      ),
      body: tontineAsync.when(
        data: (tontine) {
          final activeCycle = openCycleOf(tontine);
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(tontineDetailsProvider(tontineId));
              ref.invalidate(joinRequestsProvider(tontineId));
              ref.invalidate(seasonInvitationsProvider(tontineId));
              if (activeCycle != null) ref.invalidate(cycleBoardProvider(activeCycle['id'] as String));
            },
            child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // En-tête avec infos principales
                _buildHeader(context, tontine),
                PreviousSeasonLink(tontine: tontine),

                // Tour en cours : cagnotte, versements de chacun, échéance
                if (activeCycle != null)
                  CycleBoardSection(cycleId: activeCycle['id'] as String, tontineId: tontineId)
                else
                  _buildCycleProgress(context, tontine),

                // Liste des membres
                // Demandes d'adhésion, à accepter ou refuser avant le démarrage
                if (tontine['status'] == 'PENDING' && tontine['creator_id'] == userProfile?['id'])
                  JoinRequestsSection(tontineId: tontineId),

                // Nouvelle saison : réponses des anciens membres
                if (tontine['status'] == 'PENDING' &&
                    tontine['creator_id'] == userProfile?['id'] &&
                    ((tontine['season'] as num?)?.toInt() ?? 1) > 1)
                  SeasonInvitationsSection(tontineId: tontineId),

                // Échanges de tours en attente d'une réponse
                SwapsSection(tontine: tontine),

                // Membres dans l'ordre de passage, avec leur ponctualité
                MembersSection(
                  tontine: tontine,
                  onRemoveMember: (userId, name) => _showRemoveMemberDialog(context, ref, tontineId, userId, name),
                ),

                // Fil d'activité de la tontine
                ActivitySection(tontine: tontine),
                const SizedBox(height: 24),
              ],
            ),
          ),
          );
        },
        loading: () => ListView(
          children: [
            Container(height: 90, color: context.appColors.header),
            const SkeletonList(count: 4, padding: EdgeInsets.all(16), shrinkWrap: true),
          ],
        ),
        error: (error, stack) => ErrorState(
          message: apiErrorMessage(error, fallback: 'Vérifiez votre connexion.'),
          onRetry: () => ref.invalidate(tontineDetailsProvider(tontineId)),
        ),
      ),
      bottomNavigationBar: tontineAsync.when(
        data: (tontine) => _buildBottomActions(context, ref, tontine),
        loading: () => const SizedBox.shrink(),
        error: (_, __) => const SizedBox.shrink(),
      ),
    );
  }

  Widget _buildHeader(BuildContext context, Map<String, dynamic> tontine) {
    final colors = context.appColors;
    final text = Theme.of(context).textTheme;
    final members = (tontine['members'] as List?)?.length ?? 0;
    final status = tontine['status'] as String?;
    final (tone, label) = switch (status) {
      'ACTIVE' => (StatusTone.success, 'En cours'),
      'PENDING' => (StatusTone.warning, 'En préparation'),
      'COMPLETED' => (StatusTone.info, 'Terminée'),
      _ => (StatusTone.neutral, _statusLabel(status)),
    };
    final description = (tontine['description'] as String?)?.trim();
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
      decoration: BoxDecoration(
        color: colors.header,
        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(28)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${formatMoney(tontine['amount_per_member'], tontine['currency'] as String?)} par membre · '
            '${_frequencyLabel(tontine['frequency'] as String?)} · '
            '$members membre${members > 1 ? 's' : ''}',
            style: text.bodyMedium?.copyWith(color: colors.onHeader.withAlpha(210)),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              StatusPill(label: label, tone: tone),
              if (((tontine['season'] as num?)?.toInt() ?? 1) > 1)
                StatusPill(label: 'Saison ${tontine['season']}', tone: StatusTone.neutral),
            ],
          ),
          if (description != null && description.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(description, style: text.bodyMedium?.copyWith(color: colors.onHeader)),
          ],
        ],
      ),
    );
  }

  static String _frequencyLabel(String? value) => frequencyLabel(value);

  static String _statusLabel(String? value) => switch (value) {
        'PENDING' => 'En préparation',
        'ACTIVE' => 'En cours',
        'COMPLETED' => 'Terminée',
        _ => value ?? '',
      };

  Widget _buildCycleProgress(BuildContext context, Map<String, dynamic> tontine) {
    final members = (tontine['members'] as List?) ?? [];
    final cycles = (tontine['cycles'] as List?) ?? [];
    final total = members.length;
    final current = cycles.length;

    if (tontine['status'] == 'COMPLETED') {
      return CompletedTontineCard(tontine: tontine);
    }

    if (tontine['status'] == 'PENDING' || total == 0) {
      final code = tontine['invite_code'] as String?;
      final text = Theme.of(context).textTheme;
      final scheme = Theme.of(context).colorScheme;
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Invitez vos proches', style: text.titleMedium),
                const SizedBox(height: 4),
                Text(
                  'Partagez ce code. Les tours commenceront quand l’administrateur démarrera la tontine.',
                  style: text.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                ),
                if (code != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.fromLTRB(16, 6, 6, 6),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: SelectableText(code, style: text.titleLarge?.copyWith(letterSpacing: 2)),
                        ),
                        IconButton(
                          tooltip: 'Copier le code',
                          icon: const Icon(Icons.copy),
                          onPressed: () {
                            Clipboard.setData(ClipboardData(text: code));
                            Haptics.tap();
                            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Code copié')));
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      );
    }

    final progress = (current / total).clamp(0.0, 1.0);

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Progression',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  Text(
                    '${(progress * 100).toInt()}%',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: Theme.of(context).colorScheme.primary,
                          fontWeight: FontWeight.bold,
                        ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: LinearProgressIndicator(
                  value: progress,
                  minHeight: 10,
                  backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Cycle $current sur $total',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showRemoveMemberDialog(BuildContext context, WidgetRef ref, String tontineId, String? memberId, String name) {
    if (memberId == null) return;
    
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Retirer un membre'),
        content: Text('Voulez-vous vraiment retirer $name de cette tontine ?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).removeMember(tontineId, memberId);
                if (context.mounted) {
                  Navigator.pop(context);
                  ref.invalidate(tontineDetailsProvider(tontineId));
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('$name a été retiré.')),
                  );
                }
              } catch (e) {
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de retirer ce membre.'))),
                  );
                }
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error, foregroundColor: Theme.of(context).colorScheme.onError),
            child: const Text('Retirer'),
          ),
        ],
      ),
    );
  }

  Widget _buildBottomActions(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    final status = tontine['status'] as String;
    final userProfile = ref.read(userProfileProvider).value;
    final isCreator = tontine['creator_id'] == userProfile?['id'];
    final Widget action;
    if (status == 'PENDING') {
      action = isCreator
          ? FilledButton.icon(
              onPressed: () => _showStartTontineDialog(context, tontine),
              icon: const Icon(Icons.play_arrow),
              label: const Text('Démarrer la tontine'),
            )
          : const Text('En attente du démarrage par l’administrateur', textAlign: TextAlign.center);
    } else {
      // Tour en cours : l'action du moment est une carte dans le tableau.
      return const SizedBox.shrink();
    }

    return SafeArea(
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surface,
          boxShadow: [BoxShadow(color: Colors.black.withAlpha(26), blurRadius: 10, offset: const Offset(0, -2))],
        ),
        child: SizedBox(width: double.infinity, child: action),
      ),
    );
  }

  void _showStartTontineDialog(BuildContext context, Map<String, dynamic> tontine) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => PreStartCheckSheet(tontine: tontine),
    );
  }
}

/// Bilan des membres (score de confiance) affiché à l'admin juste avant de
/// démarrer la tontine, avec la possibilité de retirer un membre en qui il
/// n'a pas confiance avant que la rotation ne commence.
class PreStartCheckSheet extends ConsumerWidget {
  final Map<String, dynamic> tontine;
  const PreStartCheckSheet({super.key, required this.tontine});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final members = (tontine['members'] as List? ?? []).cast<Map<String, dynamic>>();
    final pendingRequests = ref.watch(joinRequestsProvider(tontine['id'] as String)).value?.length ?? 0;

    return DraggableScrollableSheet(
      initialChildSize: 0.7,
      minChildSize: 0.4,
      maxChildSize: 0.9,
      expand: false,
      builder: (context, scrollController) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Vérifier les membres avant de démarrer', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 4),
            Text(
              'Consultez la ponctualité de chacun dans ses autres tontines. Vous pouvez encore retirer un membre maintenant ; ce sera impossible une fois la rotation lancée.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            if (pendingRequests > 0) ...[
              const SizedBox(height: 12),
              StatusPill(
                label: pendingRequests == 1
                    ? '1 demande d’adhésion sans réponse sera annulée'
                    : '$pendingRequests demandes d’adhésion sans réponse seront annulées',
                tone: StatusTone.warning,
                icon: Icons.info_outline,
              ),
            ],
            const SizedBox(height: 12),
            Expanded(
              child: ListView.separated(
                controller: scrollController,
                itemCount: members.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (context, index) {
                  final membership = members[index];
                  final user = membership['user'] as Map<String, dynamic>?;
                  final name = user?['full_name'] ?? 'Inconnu';
                  final role = membership['role'] as String;
                  final reliability = Reliability.fromJson(user?['reliability']);
                  return ListTile(
                    leading: MemberAvatar(userId: user?['id'] as String?, name: name.toString(), avatarKey: user?['avatar_key'] as String?),
                    title: Text(name),
                    subtitle: Text(
                      role == 'ADMIN' ? 'Administrateur · ${reliability.label}' : reliability.label,
                      style: TextStyle(color: reliability.color(context)),
                    ),
                    trailing: role != 'ADMIN'
                        ? IconButton(
                            icon: Icon(Icons.person_remove, color: Theme.of(context).colorScheme.error, size: 20),
                            onPressed: () {
                              Navigator.pop(context);
                              _confirmRemoveBeforeStart(context, ref, tontine['id'], user?['id'], name);
                            },
                          )
                        : null,
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () => _confirmStart(context, ref, tontine),
                icon: const Icon(Icons.play_arrow),
                label: const Text('Tout est en ordre, démarrer la tontine'),
                style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 14)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _confirmRemoveBeforeStart(BuildContext context, WidgetRef ref, String tontineId, String? memberId, String name) {
    if (memberId == null) return;
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Retirer un membre'),
        content: Text('Voulez-vous vraiment retirer $name de cette tontine avant de démarrer ?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).removeMember(tontineId, memberId);
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ref.invalidate(tontineDetailsProvider(tontineId));
                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$name a été retiré.')));
                }
              } catch (e) {
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de retirer ce membre.'))),
                  );
                }
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error, foregroundColor: Theme.of(context).colorScheme.onError),
            child: const Text('Retirer'),
          ),
        ],
      ),
    );
  }

  void _confirmStart(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Démarrer la tontine'),
        content: Text('Voulez-vous vraiment démarrer la tontine "${tontine['name']}" ? Cela créera le premier cycle et l\'ordre des membres ne pourra plus être modifié.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).startTontine(tontine['id']);
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  if (context.mounted) Navigator.pop(context);
                  ref.invalidate(tontineDetailsProvider(tontine['id']));
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Tontine démarrée !')));
                }
              } catch (e) {
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de démarrer la tontine.'))),
                  );
                }
              }
            },
            child: const Text('Confirmer'),
          ),
        ],
      ),
    );
  }
}

class TontineSettingsSheet extends StatelessWidget {
  final Map<String, dynamic> tontine;
  final bool isCreator;

  /// Écran de la tontine, qui ouvre les dialogues une fois la feuille fermée.
  final BuildContext host;
  final WidgetRef hostRef;

  const TontineSettingsSheet({
    super.key,
    required this.tontine,
    required this.isCreator,
    required this.host,
    required this.hostRef,
  });

  @override
  Widget build(BuildContext context) {
    final status = tontine['status'] as String?;
    // Mêmes règles que l'API : on ne rejoint, ne supprime ni n'invite
    // qu'avant le démarrage ; on ne quitte pas une tontine terminée.
    final pending = status == 'PENDING';
    final completed = status == 'COMPLETED';
    final code = (tontine['invite_code'] as String?) ?? '';
    final error = Theme.of(context).colorScheme.error;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Réglages de la tontine', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            if (pending && code.isNotEmpty) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                child: QrImageView(data: code, version: QrVersions.auto, size: 150.0, backgroundColor: Colors.white),
              ),
              const SizedBox(height: 8),
              SelectableText(code, style: Theme.of(context).textTheme.titleLarge?.copyWith(letterSpacing: 2)),
              const SizedBox(height: 8),
              ListTile(
                leading: const Icon(Icons.share),
                title: const Text('Inviter un membre'),
                subtitle: const Text('Partager le code par message'),
                onTap: () {
                  Share.share(
                    'Rejoins ma tontine "${tontine['name']}" sur Likelemba !\n\n'
                    'Code d\'invitation : $code\n\n'
                    'Si tu as déjà l\'application, utilise ce code pour rejoindre le groupe. '
                    'Sinon, découvre Likelemba ici : ${SiteLinks.pilot}',
                  );
                },
                trailing: IconButton(
                  tooltip: 'Copier le code',
                  icon: const Icon(Icons.copy),
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: code));
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Code copié')));
                  },
                ),
              ),
            ] else
              ListTile(
                leading: const Icon(Icons.lock_outline),
                title: Text(completed ? 'Tontine terminée' : 'Inscriptions closes'),
                subtitle: Text(completed
                    ? 'Chaque membre a reçu son tour. L’historique reste consultable.'
                    : 'On ne rejoint plus une tontine une fois les tours lancés.'),
              ),
            // Réservé à l'administrateur : un document à l'en-tête de Likelemba
            // qui recense les versements de chacun ne circule pas entre membres.
            if (!pending && isCreator)
              ListTile(
                leading: const Icon(Icons.picture_as_pdf_outlined),
                title: const Text('Relevé PDF de la tontine'),
                subtitle: const Text('Synthèse, tous les tours et les versements de chacun'),
                onTap: () {
                  Navigator.pop(context);
                  exportTontineStatement(host, hostRef, tontine);
                },
              ),
            if (isCreator) ...[
              // Même règle que l'API : une tontine terminée ne se modifie plus.
              if (!completed)
                ListTile(
                  leading: const Icon(Icons.edit_outlined),
                  title: const Text('Modifier les informations'),
                  onTap: () {
                    Navigator.pop(context);
                    showDialog(context: host, builder: (_) => EditTontineDialog(tontine: tontine));
                  },
                ),
              if (pending) ...[
                ListTile(
                  leading: const Icon(Icons.qr_code_2),
                  title: const Text('Régénérer le code d’invitation'),
                  subtitle: const Text('L’ancien code cesse aussitôt de fonctionner'),
                  onTap: () {
                    Navigator.pop(context);
                    _showRegenerateInviteDialog(host, hostRef, tontine);
                  },
                ),
                const Divider(),
                ListTile(
                  leading: Icon(Icons.delete_outline, color: error),
                  title: Text('Supprimer la tontine', style: TextStyle(color: error)),
                  onTap: () {
                    Navigator.pop(context);
                    _showDeleteDialog(host, hostRef, tontine);
                  },
                ),
              ],
            ] else if (!completed) ...[
              const Divider(),
              ListTile(
                leading: Icon(Icons.exit_to_app, color: error),
                title: Text('Quitter la tontine', style: TextStyle(color: error)),
                onTap: () {
                  Navigator.pop(context);
                  _showLeaveTontineDialog(host, hostRef, tontine);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _showRegenerateInviteDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    final messenger = ScaffoldMessenger.of(context);
    final container = ProviderScope.containerOf(context, listen: false);
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Régénérer le code d\'invitation'),
        content: const Text(
          'L\'ancien code et QR code cesseront immédiatement de fonctionner. '
          'Vous devrez repartager le nouveau code aux futurs membres.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).regenerateInviteCode(tontine['id'] as String);
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                container.invalidate(tontineDetailsProvider(tontine['id']));
                messenger.showSnackBar(const SnackBar(content: Text('Nouveau code d\'invitation généré.')));
              } catch (e) {
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                messenger.showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de régénérer le code.'))),
                );
              }
            },
            child: const Text('Régénérer'),
          ),
        ],
      ),
    );
  }

  void _showLeaveTontineDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    final messenger = ScaffoldMessenger.of(context);
    final container = ProviderScope.containerOf(context, listen: false);
    final router = GoRouter.of(context);
    final api = ref.read(apiServiceProvider);
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Quitter la tontine'),
        content: Text(
          tontine['status'] == 'ACTIVE'
              ? 'Voulez-vous vraiment quitter « ${tontine['name']} » ?\n\n'
                  'C’est possible si votre versement du tour en cours est validé, si vous n’êtes pas le bénéficiaire '
                  'de ce tour et si vous n’avez pas encore reçu la cagnotte. Les sommes déjà versées se règlent '
                  'directement avec le groupe : Likelemba ne détient pas l’argent.'
              : 'Voulez-vous vraiment quitter « ${tontine['name']} » ?',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await api.leaveTontine(tontine['id']);
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                container.invalidate(userTontinesProvider);
                container.invalidate(tontineListProvider);
                Haptics.success();
                messenger.showSnackBar(
                  SnackBar(content: Text('Vous avez quitté « ${tontine['name']} ».')),
                );
                router.goNamed('home');
              } catch (e) {
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                // Message de l'API : tour en cours non réglé, bénéficiaire actuel…
                messenger.showSnackBar(
                  SnackBar(
                    duration: const Duration(seconds: 6),
                    content: Text(apiErrorMessage(e, fallback: 'Impossible de quitter cette tontine.')),
                  ),
                );
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error, foregroundColor: Theme.of(context).colorScheme.onError),
            child: const Text('Quitter'),
          ),
        ],
      ),
    );
  }

  void _showDeleteDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    final messenger = ScaffoldMessenger.of(context);
    final container = ProviderScope.containerOf(context, listen: false);
    final router = GoRouter.of(context);
    final api = ref.read(apiServiceProvider);
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Supprimer la tontine'),
        content: const Text('Voulez-vous vraiment supprimer cette tontine ? Cette action est irréversible.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await api.deleteTontine(tontine['id']);
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                container.invalidate(userTontinesProvider);
                container.invalidate(tontineListProvider);
                messenger.showSnackBar(const SnackBar(content: Text('Tontine supprimée.')));
                router.goNamed('home');
              } catch (e) {
                if (dialogContext.mounted) Navigator.pop(dialogContext);
                messenger.showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de supprimer cette tontine.'))),
                );
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error, foregroundColor: Theme.of(context).colorScheme.onError),
            child: const Text('Supprimer'),
          ),
        ],
      ),
    );
  }
}

class EditTontineDialog extends ConsumerStatefulWidget {
  final Map<String, dynamic> tontine;
  const EditTontineDialog({super.key, required this.tontine});

  @override
  ConsumerState<EditTontineDialog> createState() => _EditTontineDialogState();
}

class _EditTontineDialogState extends ConsumerState<EditTontineDialog> {
  late TextEditingController _nameController;
  late TextEditingController _descriptionController;
  late TextEditingController _amountController;
  late String _frequency;
  late int _graceDays;
  String? _amountError;
  bool _isLoading = false;

  /// Avant le démarrage, l'API accepte aussi de corriger le montant, la
  /// fréquence et le délai de grâce ; ensuite, seulement le nom et la description.
  bool get _pending => widget.tontine['status'] == 'PENDING';
  String get _currency => (widget.tontine['currency'] as String?) ?? 'EUR';

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.tontine['name']);
    _descriptionController = TextEditingController(text: widget.tontine['description'] ?? '');
    // « 50.00 » renvoyé par l'API devient « 50 » (ou « 12,50 ») : sinon les
    // centimes vides seraient refusés pour le franc congolais.
    final amount = double.tryParse('${widget.tontine['amount_per_member'] ?? ''}');
    _amountController = TextEditingController(
      text: amount == null
          ? ''
          : amount == amount.roundToDouble()
              ? amount.toInt().toString()
              : amount.toStringAsFixed(2).replaceAll('.', ','),
    );
    _frequency = (widget.tontine['frequency'] as String?) ?? 'MONTHLY';
    _graceDays = ((widget.tontine['grace_days'] as num?) ?? maxGraceDays).toInt();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _descriptionController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final data = <String, dynamic>{
      'name': _nameController.text.trim(),
      'description': _descriptionController.text.trim(),
    };
    if (_pending) {
      final error = validateContribution(_amountController.text, _currency);
      setState(() => _amountError = error);
      if (error != null) return;
      data['amount_per_member'] = parseContribution(_amountController.text);
      data['frequency'] = _frequency;
      data['grace_days'] = _graceDays;
    }
    setState(() => _isLoading = true);
    try {
      await ref.read(apiServiceProvider).updateTontine(widget.tontine['id'], data);
      if (mounted) {
        final messenger = ScaffoldMessenger.of(context);
        Navigator.pop(context);
        ref.invalidate(tontineDetailsProvider(widget.tontine['id']));
        ref.invalidate(userTontinesProvider);
        messenger.showSnackBar(const SnackBar(content: Text('Tontine mise à jour')));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de mettre à jour la tontine.'))),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Modifier la tontine'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _nameController,
              decoration: const InputDecoration(labelText: 'Nom'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _descriptionController,
              decoration: const InputDecoration(labelText: 'Description'),
              maxLines: 3,
              minLines: 1,
            ),
            if (_pending) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _amountController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                  labelText: 'Cotisation par membre',
                  suffixText: currencySymbol(_currency),
                  errorText: _amountError,
                ),
                onChanged: (_) {
                  if (_amountError != null) setState(() => _amountError = null);
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _frequency,
                decoration: const InputDecoration(labelText: 'Fréquence'),
                items: [
                  for (final f in const ['DAILY', 'WEEKLY', 'MONTHLY'])
                    DropdownMenuItem(value: f, child: Text(frequencyLabel(f))),
                ],
                onChanged: (v) => setState(() => _frequency = v ?? _frequency),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _graceDays,
                decoration: const InputDecoration(labelText: 'Délai de grâce'),
                items: [
                  for (var d = 0; d <= maxGraceDays; d++)
                    DropdownMenuItem(value: d, child: Text(graceDaysLabel(d))),
                ],
                onChanged: (v) => setState(() => _graceDays = v ?? _graceDays),
              ),
            ] else ...[
              const SizedBox(height: 12),
              Text(
                'Le montant, la devise et le rythme sont figés depuis le démarrage.',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
              ),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Annuler')),
        ElevatedButton(
          onPressed: _isLoading ? null : _save,
          child: _isLoading
              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Enregistrer'),
        ),
      ],
    );
  }
}
