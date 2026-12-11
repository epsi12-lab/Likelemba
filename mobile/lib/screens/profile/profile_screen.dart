import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../../services/api_service.dart';
import '../../services/pdf_service.dart';
import '../../utils/statement.dart';
import '../../providers/user_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/dates.dart';
import '../../utils/links.dart';
import '../../utils/theme.dart';
import '../../providers/settings_provider.dart';
import '../../widgets/brand_logo.dart';
import '../../utils/declarations.dart';
import '../../utils/pin_validator.dart';
import '../../widgets/member_avatar.dart';
import '../notifications/notifications_screen.dart';
import '../../services/push_service.dart';
import '../../widgets/ui.dart';
import '../../utils/reliability.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(userProfileProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Mon Profil'),
        actions: [
          userAsync.when(
            data: (user) => IconButton(
              icon: const Icon(Icons.edit),
              onPressed: () {
                showDialog(
                  context: context,
                  builder: (context) => EditProfileDialog(user: user),
                );
              },
            ),
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
          ),
        ],
      ),
      body: userAsync.when(
        data: (user) => SingleChildScrollView(
          child: Column(
            children: [
              // En-tête du profil
              _buildProfileHeader(context, user, ref),
              
              // Ponctualité, visible par les membres de vos tontines
              _buildReliabilityCard(context, Reliability.fromJson(user['reliability'])),
              
              // Tontines en cours et tours reçus, calculés par l'API
              _buildStatsSection(context, user),
              
              // Options du menu
              _buildMenuSection(context),
              
              // Bouton de déconnexion
              _buildLogoutButton(context, ref),

              // Suppression du compte, exigée par Google Play et l'App Store
              _buildDeleteAccountButton(context),
              const SizedBox(height: 24),
            ],
          ),
        ),
        loading: () => const SkeletonList(count: 4, padding: EdgeInsets.all(16)),
        error: (error, stack) => ErrorState(
          message: apiErrorMessage(error, fallback: 'Vérifiez votre connexion.'),
          onRetry: () => ref.invalidate(userProfileProvider),
        ),
      ),
    );
  }

  Widget _buildProfileHeader(BuildContext context, Map<String, dynamic> user, WidgetRef ref) {
    final name = user['full_name'] ?? 'Utilisateur';
    final phone = user['phone_number'] ?? '';

    final colors = context.appColors;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 28),
      decoration: BoxDecoration(
        color: colors.header,
        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(28)),
      ),
      child: Column(
        children: [
          Stack(
            children: [
              MemberAvatar(
                userId: user['id'] as String?,
                name: name.toString(),
                avatarKey: user['avatar_key'] as String?,
                radius: 50,
                backgroundColor: Theme.of(context).colorScheme.primary,
                foregroundColor: Theme.of(context).colorScheme.onPrimary,
              ),
              Positioned(
                bottom: 0,
                right: 0,
                child: CircleAvatar(
                  radius: 18,
                  backgroundColor: Theme.of(context).colorScheme.secondary,
                  child: IconButton(
                    tooltip: 'Changer la photo de profil',
                    icon: Icon(Icons.camera_alt, size: 18, color: Theme.of(context).colorScheme.onSecondary),
                    onPressed: () => _showPhotoOptions(context, ref, hasPhoto: user['avatar_key'] != null),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            name,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(color: colors.onHeader),
          ),
          const SizedBox(height: 4),
          Text(
            phone,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: colors.onHeader.withAlpha(200)),
          ),
        ],
      ),
    );
  }

  Future<void> _showPhotoOptions(BuildContext context, WidgetRef ref, {required bool hasPhoto}) async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const ListTile(
              title: Text('Photo de profil'),
              subtitle: Text('Visible uniquement par les membres de vos tontines.'),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choisir dans la galerie'),
              onTap: () => Navigator.pop(sheetContext, 'gallery'),
            ),
            ListTile(
              leading: const Icon(Icons.photo_camera_outlined),
              title: const Text('Prendre une photo'),
              onTap: () => Navigator.pop(sheetContext, 'camera'),
            ),
            if (hasPhoto)
              ListTile(
                leading: Icon(Icons.delete_outline, color: Theme.of(sheetContext).colorScheme.error),
                title: Text('Retirer la photo', style: TextStyle(color: Theme.of(sheetContext).colorScheme.error)),
                onTap: () => Navigator.pop(sheetContext, 'remove'),
              ),
          ],
        ),
      ),
    );
    if (choice == null || !context.mounted) return;
    final api = ref.read(apiServiceProvider);
    try {
      if (choice == 'remove') {
        await api.deleteAvatar();
      } else {
        // Réduite sur le téléphone avant l'envoi ; l'API la recadre et
        // retire ses métadonnées (position GPS comprise).
        final image = await ImagePicker().pickImage(
          source: choice == 'camera' ? ImageSource.camera : ImageSource.gallery,
          maxWidth: 1024,
          maxHeight: 1024,
          imageQuality: 85,
        );
        if (image == null) return;
        await api.uploadAvatar(await image.readAsBytes(), filename: image.name);
      }
      ref.invalidate(userProfileProvider);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(choice == 'remove' ? 'Photo retirée' : 'Photo de profil mise à jour')),
      );
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(apiErrorMessage(e, fallback: 'Erreur lors de l\'envoi de la photo.'))),
      );
    }
  }

  Widget _buildReliabilityCard(BuildContext context, Reliability reliability) {
    final scheme = Theme.of(context).colorScheme;
    final color = reliability.color(context);
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Ponctualité', style: Theme.of(context).textTheme.titleMedium)),
                  SizedBox(
                    width: 70,
                    height: 70,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        SizedBox.expand(
                          child: CircularProgressIndicator(
                            value: reliability.isNew ? 0 : reliability.rate! / 100,
                            strokeWidth: 8,
                            backgroundColor: scheme.surfaceContainerHighest,
                            valueColor: AlwaysStoppedAnimation<Color>(color),
                            semanticsLabel: 'Ponctualité',
                            semanticsValue: reliability.label,
                          ),
                        ),
                        Text(
                          reliability.isNew ? '–' : '${reliability.rate} %',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: color),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(reliability.label, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              Text(
                'Calculée sur vos 12 derniers versements validés, d’après la date de paiement déclarée '
                'et le délai de grâce de chaque tontine. Les membres de vos tontines la voient.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStatsSection(BuildContext context, Map<String, dynamic> user) {
    final stats = user['stats'] is Map ? user['stats'] as Map : const {};
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(
        children: [
          Expanded(
            child: _buildStatCard(
              context,
              icon: Icons.groups,
              value: '${stats['active_tontines'] ?? 0}',
              label: 'Tontines en cours',
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: _buildStatCard(
              context,
              icon: Icons.savings_outlined,
              value: '${stats['turns_received'] ?? 0}',
              label: 'Tours reçus',
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatCard(
    BuildContext context, {
    required IconData icon,
    required String value,
    required String label,
  }) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            Icon(icon, color: Theme.of(context).colorScheme.primary, size: 32),
            const SizedBox(height: 8),
            Text(
              value,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.bold,
                  ),
            ),
            Text(
              label,
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMenuSection(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Card(
        child: Column(
          children: [
            _buildMenuItem(
              context,
              icon: Icons.lock_outline,
              title: 'Changer le PIN',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const ChangePinDialog(),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.history,
              title: 'Mes versements',
              onTap: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (context) => const DeclarationHistoryScreen()),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.notifications_outlined,
              title: 'Notifications',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const NotificationSettingsDialog(),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.dark_mode_outlined,
              title: 'Apparence',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const AppearanceDialog(),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.help_outline,
              title: 'Aide & Support',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const HelpDialog(),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.description_outlined,
              title: 'Conditions d\'utilisation',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const CGUDialogContent(),
                );
              },
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.privacy_tip_outlined,
              title: 'Confidentialité',
              onTap: () => openLink(context, SiteLinks.privacy),
            ),
            const Divider(height: 1),
            _buildMenuItem(
              context,
              icon: Icons.info_outline,
              title: 'À propos de Likelemba',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => const AboutDialogContent(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMenuItem(
    BuildContext context, {
    required IconData icon,
    required String title,
    required VoidCallback onTap,
  }) {
    return ListTile(
      leading: Icon(icon, color: Theme.of(context).colorScheme.primary),
      title: Text(title),
      trailing: const Icon(Icons.chevron_right),
      onTap: onTap,
    );
  }

  Widget _buildLogoutButton(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: OutlinedButton.icon(
        onPressed: () {
          showDialog(
            context: context,
            builder: (context) => AlertDialog(
              title: const Text('Déconnexion'),
              content: const Text('Voulez-vous vraiment vous déconnecter ?'),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Annuler'),
                ),
                ElevatedButton(
                  onPressed: () async {
                    final router = GoRouter.of(context);
                    Navigator.pop(context);
                    // Désinscrire l'appareil tant que la session est valide,
                    // puis effacer la session.
                    await ref.read(pushServiceProvider).stop();
                    await ref.read(apiServiceProvider).logout();
                    router.goNamed('login');
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Theme.of(context).colorScheme.error,
                    foregroundColor: Theme.of(context).colorScheme.onError,
                  ),
                  child: const Text('Déconnexion'),
                ),
              ],
            ),
          );
        },
        icon: Icon(Icons.logout, color: Theme.of(context).colorScheme.error),
        label: Text(
          'Se déconnecter',
          style: TextStyle(color: Theme.of(context).colorScheme.error),
        ),
        style: OutlinedButton.styleFrom(
          side: BorderSide(color: Theme.of(context).colorScheme.error),
          padding: const EdgeInsets.symmetric(vertical: 12),
          minimumSize: const Size(double.infinity, 48),
        ),
      ),
    );
  }

  Widget _buildDeleteAccountButton(BuildContext context) {
    return TextButton(
      onPressed: () {
        showDialog(
          context: context,
          builder: (context) => const DeleteAccountDialog(),
        );
      },
      style: TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
      child: const Text('Supprimer mon compte'),
    );
  }
}

class HelpDialog extends StatelessWidget {
  const HelpDialog({super.key});

  @override
  Widget build(BuildContext context) {
    final link = TextStyle(
      color: Theme.of(context).colorScheme.primary,
      decoration: TextDecoration.underline,
    );
    return AlertDialog(
      title: const Text('Aide & Support'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.menu_book_outlined),
            title: Text('Guide d’utilisation', style: link),
            onTap: () => openLink(context, SiteLinks.guide),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.quiz_outlined),
            title: Text('Questions fréquentes', style: link),
            onTap: () => openLink(context, SiteLinks.faq),
          ),
          const Divider(),
          const Text('Une question, un souci ? Écrivez-nous :'),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.mail_outline),
            title: Text(SiteLinks.supportEmail, style: link),
            onTap: () => openLink(context, 'mailto:${SiteLinks.supportEmail}'),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.phone_outlined),
            title: Text(SiteLinks.supportPhoneLabel, style: link),
            onTap: () => openLink(context, 'tel:${SiteLinks.supportPhone}'),
          ),
          const SizedBox(height: 8),
          Text(
            'Nous ne vous demanderons jamais votre code PIN.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Fermer'),
        ),
      ],
    );
  }
}

class CGUDialogContent extends StatelessWidget {
  const CGUDialogContent({super.key});

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Conditions Générales'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Likelemba est un registre partagé : l’application ne détient, ne reçoit et ne transfère jamais l’argent des membres. '
              'Chacun verse sa cotisation par ses propres moyens et la déclare ; l’administrateur du groupe la valide. '
              'Les tontines sont gérées par les membres eux-mêmes, qui restent responsables de leurs engagements. '
              'Aucun frais n’est facturé pendant la phase pilote.',
              style: TextStyle(fontSize: 14),
            ),
            const SizedBox(height: 20),
            const Divider(),
            const SizedBox(height: 10),
            const Text(
              'Versions complètes sur notre site :',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
            ),
            TextButton.icon(
              onPressed: () => openLink(context, SiteLinks.cgu),
              icon: const Icon(Icons.description_outlined),
              label: const Text('Conditions d’utilisation'),
            ),
            TextButton.icon(
              onPressed: () => openLink(context, SiteLinks.privacy),
              icon: const Icon(Icons.privacy_tip_outlined),
              label: const Text('Politique de confidentialité'),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Fermer'),
        ),
      ],
    );
  }
}

class AboutDialogContent extends StatelessWidget {
  const AboutDialogContent({super.key});

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('À propos de Likelemba'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const BrandLogo(width: 180),
            const SizedBox(height: 8),
            Text(
              'Version pilote 0.1.0',
              style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12),
            ),
            const SizedBox(height: 20),
            const Text(
              'Organisez vos tontines entre proches, ici ou dans la diaspora : chacun déclare ses versements, '
              'le groupe voit qui a payé, et l’argent reste entre vos mains.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14),
            ),
            const SizedBox(height: 20),
            const Text(
              'Le registre de confiance de vos tontines.',
              style: TextStyle(fontStyle: FontStyle.italic),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            const Divider(),
            const SizedBox(height: 10),
            TextButton.icon(
              onPressed: () => openLink(context, SiteLinks.home),
              icon: const Icon(Icons.language),
              label: const Text('Visiter notre site web'),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Fermer'),
        ),
      ],
    );
  }
}

class EditProfileDialog extends ConsumerStatefulWidget {
  final Map<String, dynamic> user;
  const EditProfileDialog({super.key, required this.user});

  @override
  ConsumerState<EditProfileDialog> createState() => _EditProfileDialogState();
}

class _EditProfileDialogState extends ConsumerState<EditProfileDialog> {
  late TextEditingController _nameController;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.user['full_name'] ?? widget.user['name']);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Éditer le profil'),
      content: TextField(
        controller: _nameController,
        decoration: const InputDecoration(labelText: 'Nom complet'),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Annuler'),
        ),
        ElevatedButton(
          onPressed: () async {
            try {
              await ref.read(apiServiceProvider).updateProfile(
                fullName: _nameController.text,
              );
              if (context.mounted) {
                final messenger = ScaffoldMessenger.of(context);
                Navigator.pop(context);
                ref.invalidate(userProfileProvider);
                messenger.showSnackBar(
                  const SnackBar(content: Text('Profil mis à jour !')),
                );
              }
            } catch (e) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de mettre à jour le profil.'))),
                );
              }
            }
          },
          child: const Text('Enregistrer'),
        ),
      ],
    );
  }
}

class ChangePinDialog extends ConsumerStatefulWidget {
  const ChangePinDialog({super.key});

  @override
  ConsumerState<ChangePinDialog> createState() => _ChangePinDialogState();
}

class _ChangePinDialogState extends ConsumerState<ChangePinDialog> {
  final _currentPinController = TextEditingController();
  final _newPinController = TextEditingController();
  final _confirmPinController = TextEditingController();
  bool _isLoading = false;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Changer le PIN'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _currentPinController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'PIN actuel'),
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            ),
            TextField(
              controller: _newPinController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Nouveau PIN (6 chiffres)'),
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            ),
            TextField(
              controller: _confirmPinController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Confirmer le nouveau PIN'),
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Annuler'),
        ),
        ElevatedButton(
          onPressed: _isLoading ? null : () async {
            if (_newPinController.text != _confirmPinController.text) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Les nouveaux PIN ne correspondent pas')),
              );
              return;
            }

            final pinError = validateNewPin(_newPinController.text);
            if (pinError != null) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text(pinError)),
              );
              return;
            }

            setState(() => _isLoading = true);
            try {
              await ref.read(apiServiceProvider).updatePin(
                currentPin: _currentPinController.text,
                newPin: _newPinController.text,
              );
              if (context.mounted) {
                final messenger = ScaffoldMessenger.of(context);
                Navigator.pop(context);
                messenger.showSnackBar(
                  const SnackBar(content: Text('PIN mis à jour avec succès')),
                );
              }
            } catch (e) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de mettre à jour le PIN.'))),
                );
              }
            } finally {
              if (mounted) setState(() => _isLoading = false);
            }
          },
          child: _isLoading ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Changer'),
        ),
      ],
    );
  }
}

/// Historique de mes versements déclarés, filtrable par année, exportable en PDF.
class DeclarationHistoryScreen extends ConsumerStatefulWidget {
  const DeclarationHistoryScreen({super.key});

  @override
  ConsumerState<DeclarationHistoryScreen> createState() => _DeclarationHistoryScreenState();
}

class _DeclarationHistoryScreenState extends ConsumerState<DeclarationHistoryScreen> {
  // null = toutes les années (pas de filtre / pas d'archivage)
  int? _year;
  final TextEditingController _searchController = TextEditingController();
  bool _showSearch = false;
  String _search = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  static String _tontineName(dynamic d) => d['tontine']?['name'] as String? ?? 'Tontine';

  List _filterBySearch(List declarations) {
    if (_search.isEmpty) return declarations;
    final query = _search.toLowerCase();
    return declarations.where((d) => _tontineName(d).toLowerCase().contains(query)).toList();
  }

  /// Relevé PDF : tout l'historique de la période (toutes les pages de
  /// l'API, pas seulement les 100 lignes affichées), avec la recherche en cours.
  Future<void> _exportPdf(Map<String, dynamic>? user) async {
    final messenger = ScaffoldMessenger.of(context);
    messenger.showSnackBar(const SnackBar(content: Text('Préparation du relevé…')));
    try {
      final all = await ref.read(apiServiceProvider).getAllMyDeclarations(year: _year);
      final lines = _filterBySearch(all).cast<Map>().map(StatementLine.fromDeclaration).toList();
      await PdfService.generateAndPrintHistory(
        userName: (user?['full_name'] as String?) ?? 'Utilisateur',
        phoneNumber: (user?['phone_number'] as String?) ?? '',
        period: statementPeriod(year: _year, search: _search),
        lines: lines,
      );
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de préparer le relevé.'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(userProfileProvider);
    final resultAsync = ref.watch(myDeclarationsByYearProvider(_year));
    final currentYear = DateTime.now().year;

    return Scaffold(
      appBar: AppBar(
        title: _showSearch
            ? TextField(
                controller: _searchController,
                autofocus: true,
                decoration: const InputDecoration(
                  hintText: 'Rechercher par nom de tontine…',
                  border: InputBorder.none,
                ),
                onChanged: (value) => setState(() => _search = value),
              )
            : const Text('Mes versements'),
        actions: [
          IconButton(
            tooltip: 'Rechercher',
            icon: Icon(_showSearch ? Icons.close : Icons.search),
            onPressed: () => setState(() {
              _showSearch = !_showSearch;
              if (!_showSearch) {
                _searchController.clear();
                _search = '';
              }
            }),
          ),
          PopupMenuButton<int?>(
            icon: const Icon(Icons.calendar_month_outlined),
            tooltip: 'Filtrer par année',
            onSelected: (value) => setState(() => _year = value),
            itemBuilder: (context) => [
              const PopupMenuItem(value: null, child: Text('Toutes les années')),
              for (int y = currentYear; y >= currentYear - 5; y--) PopupMenuItem(value: y, child: Text('$y')),
            ],
          ),
          IconButton(
            icon: const Icon(Icons.picture_as_pdf),
            tooltip: _year == null ? 'Télécharger le relevé PDF' : 'Télécharger le relevé PDF de $_year',
            onPressed: resultAsync.when(
              data: (result) => () => _exportPdf(userAsync.value),
              loading: () => null,
              error: (_, __) => null,
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_year != null)
            Container(
              width: double.infinity,
              color: Theme.of(context).colorScheme.primaryContainer,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                children: [
                  Icon(Icons.filter_alt, size: 16, color: Theme.of(context).colorScheme.onPrimaryContainer),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Année $_year uniquement',
                      style: TextStyle(color: Theme.of(context).colorScheme.onPrimaryContainer),
                    ),
                  ),
                  TextButton(
                    onPressed: () => setState(() => _year = null),
                    child: const Text('Réinitialiser'),
                  ),
                ],
              ),
            ),
          Expanded(
            child: resultAsync.when(
              data: (result) {
                final declarations = _filterBySearch(result['data'] as List);
                if (declarations.isEmpty) {
                  return ListView(children: [
                    EmptyState(
                      icon: Icons.receipt_long_outlined,
                      title: _search.isNotEmpty || _year != null ? 'Aucun résultat' : 'Aucun versement pour l’instant',
                      message: _search.isNotEmpty || _year != null
                          ? 'Essayez une autre recherche ou une autre année.'
                          : 'Vos versements déclarés apparaîtront ici, avec leur statut. Vous pourrez les exporter en PDF.',
                    ),
                  ]);
                }
                final total = (result['total'] as num?)?.toInt() ?? 0;
                final truncated = _search.isEmpty && total > declarations.length;
                return ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: declarations.length + (truncated ? 1 : 0),
                  itemBuilder: (context, index) {
                    if (index == declarations.length) {
                      return Padding(
                        padding: const EdgeInsets.all(12),
                        child: Text(
                          'Les ${declarations.length} versements les plus récents sur $total sont affichés. '
                          'Le relevé PDF les contient tous.',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                color: Theme.of(context).colorScheme.onSurfaceVariant,
                              ),
                        ),
                      );
                    }
                    final d = declarations[index];
                    final style = declarationStatusStyle(d['status'] as String?);
                    final paidOn = parseApiDate(d['paid_on']);
                    return Card(
                      child: ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                        title: Text(_tontineName(d), style: Theme.of(context).textTheme.titleSmall),
                        subtitle: Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            [
                              if (paidOn != null) 'Payé le ${formatDayMonthYear(paidOn)}',
                              paymentMethodLabel(d['method'] as String?).split(' (').first,
                            ].join(' · '),
                          ),
                        ),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              formatMoney(d['amount'], d['currency'] as String?),
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                            const SizedBox(height: 4),
                            StatusPill(label: style.short, tone: style.tone),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
              loading: () => const SkeletonList(padding: EdgeInsets.all(16)),
              error: (err, stack) => ErrorState(
                message: apiErrorMessage(err, fallback: 'Chargement impossible.'),
                onRetry: () => ref.invalidate(myDeclarationsByYearProvider(_year)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Suppression définitive du compte. L'API la refuse tant que l'utilisateur
/// participe à une tontine en attente ou en cours, et en donne la liste.
class DeleteAccountDialog extends ConsumerStatefulWidget {
  const DeleteAccountDialog({super.key});

  @override
  ConsumerState<DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends ConsumerState<DeleteAccountDialog> {
  final _pinController = TextEditingController();
  bool _isLoading = false;
  String? _error;

  @override
  void dispose() {
    _pinController.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    if (_pinController.text.length < 4) {
      setState(() => _error = 'Saisissez votre code PIN');
      return;
    }
    setState(() {
      _isLoading = true;
      _error = null;
    });
    final router = GoRouter.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(apiServiceProvider).deleteAccount(pin: _pinController.text);
      await ref.read(pushServiceProvider).stop();
      if (!mounted) return;
      Navigator.pop(context);
      router.goNamed('login');
      messenger.showSnackBar(
        const SnackBar(content: Text('Votre compte a été supprimé.')),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = apiErrorMessage(e, fallback: 'La suppression a échoué. Réessayez plus tard.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return AlertDialog(
      title: const Text('Supprimer mon compte'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'La suppression est définitive. Votre nom, votre numéro, votre photo, '
              'vos preuves de versement et vos notifications seront effacés.',
            ),
            const SizedBox(height: 8),
            const Text(
              'Dans les tontines terminées, vos versements restent visibles des autres '
              'membres sous le nom « Compte supprimé », pour que leur historique reste juste.',
            ),
            const SizedBox(height: 8),
            const Text(
              'Si vous participez encore à une tontine en attente ou en cours, '
              'quittez-la ou attendez sa fin avant de supprimer votre compte.',
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _pinController,
              obscureText: true,
              autofocus: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(
                labelText: 'Code PIN pour confirmer',
                errorText: _error,
                errorMaxLines: 5,
              ),
              onSubmitted: (_) => _isLoading ? null : _delete(),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _isLoading ? null : () => Navigator.pop(context),
          child: const Text('Annuler'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: scheme.error,
            foregroundColor: scheme.onError,
          ),
          onPressed: _isLoading ? null : _delete,
          child: _isLoading
              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Supprimer'),
        ),
      ],
    );
  }
}

/// Choix de l'apparence : comme le téléphone, clair ou sombre.
class AppearanceDialog extends ConsumerWidget {
  const AppearanceDialog({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(themeModeProvider);
    return AlertDialog(
      title: const Text('Apparence'),
      contentPadding: const EdgeInsets.symmetric(vertical: 12),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final mode in ThemeMode.values)
            ListTile(
              leading: Icon(switch (mode) {
                ThemeMode.system => Icons.brightness_auto_outlined,
                ThemeMode.light => Icons.light_mode_outlined,
                ThemeMode.dark => Icons.dark_mode_outlined,
              }),
              title: Text(themeModeLabel(mode)),
              trailing: mode == current
                  ? Icon(Icons.check, color: Theme.of(context).colorScheme.primary)
                  : null,
              selected: mode == current,
              onTap: () => ref.read(themeModeProvider.notifier).set(mode),
            ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Fermer'),
        ),
      ],
    );
  }
}
