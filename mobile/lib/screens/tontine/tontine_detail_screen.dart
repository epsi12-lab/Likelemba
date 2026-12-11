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
                    builder: (context) => TontineSettingsSheet(tontine: tontine, isCreator: isCreator),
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
              if (activeCycle != null) ref.invalidate(cycleBoardProvider(activeCycle['id'] as String));
            },
            child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // En-tête avec infos principales
                _buildHeader(context, tontine),

                // Tour en cours : cagnotte, versements de chacun, échéance
                if (activeCycle != null)
                  CycleBoardSection(cycleId: activeCycle['id'] as String, tontineId: tontineId)
                else
                  _buildCycleProgress(context, tontine),

                // Liste des membres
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
          StatusPill(label: label, tone: tone),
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
      return const Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 8),
        child: Card(
          child: ListTile(
            leading: Icon(Icons.celebration_outlined),
            title: Text('Tontine terminée'),
            subtitle: Text('Chaque membre a reçu son tour. L’historique reste consultable.'),
          ),
        ),
      );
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

class TontineSettingsSheet extends ConsumerWidget {
  final Map<String, dynamic> tontine;
  final bool isCreator;
  const TontineSettingsSheet({super.key, required this.tontine, required this.isCreator});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Paramètres de la tontine',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 16),
            if (tontine['invite_code'] != null) ...[
              Center(
                child: QrImageView(
                  data: tontine['invite_code'],
                  version: QrVersions.auto,
                  size: 150.0,
                  backgroundColor: Colors.white,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Code : ${tontine['invite_code']}',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
              ),
              const SizedBox(height: 16),
            ],
            ListTile(
              leading: const Icon(Icons.share),
              title: const Text('Inviter un membre'),
              subtitle: Text('Code: ${tontine['invite_code'] ?? tontine['id']}'),
              onTap: () {
                final code = tontine['invite_code'] ?? tontine['id'];
                Share.share(
                  'Rejoins ma tontine "${tontine['name']}" sur Likelemba !\n\n'
                  'Code d\'invitation : $code\n\n'
                  'Si tu as déjà l\'application, utilise ce code pour rejoindre le groupe. '
                  'Sinon, découvre Likelemba ici : ${SiteLinks.pilot}'
                );
              },
              trailing: IconButton(
                icon: const Icon(Icons.copy),
                onPressed: () {
                  final code = tontine['invite_code'] ?? tontine['id'];
                  Clipboard.setData(ClipboardData(text: code));
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Code copié dans le presse-papier !'))
                  );
                },
              ),
            ),
            if (isCreator) ...[
              ListTile(
                leading: const Icon(Icons.edit),
                title: const Text('Modifier les informations'),
                onTap: () {
                  Navigator.pop(context);
                  showDialog(
                    context: context,
                    builder: (context) => EditTontineDialog(tontine: tontine),
                  );
                },
              ),
              ListTile(
                leading: const Icon(Icons.qr_code_2),
                title: const Text('Régénérer le code d\'invitation'),
                subtitle: const Text('Invalide immédiatement l\'ancien code/lien', style: TextStyle(fontSize: 12)),
                onTap: () {
                  Navigator.pop(context);
                  _showRegenerateInviteDialog(context, ref, tontine);
                },
              ),
              ListTile(
                leading: Icon(Icons.person_remove, color: Theme.of(context).colorScheme.error),
                title: Text('Gérer les membres', style: TextStyle(color: Theme.of(context).colorScheme.error)),
                onTap: () {
                   Navigator.pop(context);
                   ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Pour retirer un membre, utilisez le bouton de retrait dans la liste des membres.')));
                },
              ),
              const Divider(),
              ListTile(
                leading: Icon(Icons.close, color: tontine['status'] == 'ACTIVE' ? Theme.of(context).colorScheme.onSurfaceVariant : Theme.of(context).colorScheme.error),
                title: Text('Supprimer la tontine', style: TextStyle(color: tontine['status'] == 'ACTIVE' ? Theme.of(context).colorScheme.onSurfaceVariant : Theme.of(context).colorScheme.error)),
                onTap: () {
                  if (tontine['status'] == 'ACTIVE') {
                     Navigator.pop(context);
                     ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Une tontine en cours ne peut pas être supprimée.')));
                  } else {
                    Navigator.pop(context);
                    _showDeleteDialog(context, ref, tontine);
                  }
                },
              ),
            ] else ...[
              ListTile(
                leading: Icon(Icons.exit_to_app, color: Theme.of(context).colorScheme.error),
                title: Text('Quitter la tontine', style: TextStyle(color: Theme.of(context).colorScheme.error)),
                onTap: () {
                  Navigator.pop(context);
                  _showLeaveTontineDialog(context, ref, tontine);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _showRegenerateInviteDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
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
                await ref.read(apiServiceProvider).regenerateInviteCode(tontine['id']);
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ref.invalidate(tontineDetailsProvider(tontine['id']));
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Nouveau code d\'invitation généré.')),
                  );
                }
              } catch (e) {
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de régénérer le code.'))),
                  );
                }
              }
            },
            child: const Text('Régénérer'),
          ),
        ],
      ),
    );
  }

  void _showLeaveTontineDialog(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Quitter la tontine'),
        content: Text(
          'Voulez-vous vraiment quitter "${tontine['name']}" ? '
          'Si un tour est en cours, votre versement doit déjà être validé et vous ne devez pas être le bénéficiaire actuel.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).leaveTontine(tontine['id']);
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ref.invalidate(userTontinesProvider);
                  ref.invalidate(tontineListProvider);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Vous avez quitté la tontine.')),
                  );
                  if (context.mounted) context.goNamed('home');
                }
              } catch (e) {
                if (dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de quitter cette tontine.'))),
                  );
                }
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
                await ref.read(apiServiceProvider).deleteTontine(tontine['id']);
                if (context.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Tontine supprimée.')));
                  if (context.mounted) {
                    // Force refresh of the tontine list
                    ref.invalidate(userTontinesProvider);
                    ref.invalidate(tontineListProvider);
                    context.goNamed('home');
                  }
                }
              } catch (e) {
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de supprimer cette tontine.'))),
                  );
                }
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
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.tontine['name']);
    _descriptionController = TextEditingController(text: widget.tontine['description'] ?? '');
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Modifier la tontine'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _nameController,
            decoration: const InputDecoration(labelText: 'Nom'),
          ),
          TextField(
            controller: _descriptionController,
            decoration: const InputDecoration(labelText: 'Description'),
            maxLines: 3,
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Annuler')),
        ElevatedButton(
          onPressed: _isLoading ? null : () async {
            setState(() => _isLoading = true);
            try {
              await ref.read(apiServiceProvider).updateTontine(widget.tontine['id'], {
                'name': _nameController.text,
                'description': _descriptionController.text,
              });
              if (context.mounted) {
                final messenger = ScaffoldMessenger.of(context);
                Navigator.pop(context);
                ref.invalidate(tontineDetailsProvider(widget.tontine['id']));
                messenger.showSnackBar(const SnackBar(content: Text('Tontine mise à jour')));
              }
            } catch (e) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de mettre à jour la tontine.'))),
                );
              }
            } finally {
              if (mounted) setState(() => _isLoading = false);
            }
          },
          child: _isLoading ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Enregistrer'),
        ),
      ],
    );
  }
}
