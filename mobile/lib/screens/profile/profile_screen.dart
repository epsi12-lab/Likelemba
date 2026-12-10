import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../services/api_service.dart';
import '../../services/pdf_service.dart';
import '../../providers/user_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/pin_validator.dart';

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
              
              // Score de confiance
              _buildTrustScoreCard(context, (user['trust_score'] ?? 0).toDouble()),
              
              // Statistiques (encore partiellement simulées pour les cycles)
              _buildStatsSection(context, user),
              
              // Options du menu
              _buildMenuSection(context),
              
              // Bouton de déconnexion
              _buildLogoutButton(context, ref),
            ],
          ),
        ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('Erreur: $error'),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => ref.refresh(userProfileProvider),
                child: const Text('Réessayer'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildProfileHeader(BuildContext context, Map<String, dynamic> user, WidgetRef ref) {
    final name = user['full_name'] ?? 'Utilisateur';
    final phone = user['phone_number'] ?? '';
    final photoUrl = user['profile_photo_url'] as String?;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      color: Theme.of(context).colorScheme.primaryContainer.withAlpha(77),
      child: Column(
        children: [
          Stack(
            children: [
              CircleAvatar(
                radius: 50,
                backgroundColor: Theme.of(context).colorScheme.primary,
                backgroundImage: photoUrl != null && photoUrl.isNotEmpty ? NetworkImage(photoUrl) : null,
                child: photoUrl == null || photoUrl.isEmpty
                    ? Text(
                        name.isNotEmpty ? name.substring(0, name.length >= 2 ? 2 : 1).toUpperCase() : '?',
                        style: const TextStyle(
                          fontSize: 32,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      )
                    : null,
              ),
              Positioned(
                bottom: 0,
                right: 0,
                child: CircleAvatar(
                  radius: 18,
                  backgroundColor: Theme.of(context).colorScheme.secondary,
                  child: IconButton(
                    icon: const Icon(Icons.camera_alt, size: 18, color: Colors.white),
                    onPressed: () => _pickAndUploadImage(context, ref),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            name,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            phone,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: Colors.grey.shade600,
                ),
          ),
        ],
      ),
    );
  }

  Future<void> _pickAndUploadImage(BuildContext context, WidgetRef ref) async {
    final picker = ImagePicker();
    final XFile? image = await picker.pickImage(source: ImageSource.gallery);

    if (image != null) {
      try {
        // Dans un vrai projet, on uploaderait le fichier vers un S3/Cloudinary.
        // Ici, pour le MVP, on simule l'URL par le chemin local ou une URL de test
        // car on n'a pas encore de service de stockage de fichiers.
        final fakeUrl = "https://ui-avatars.com/api/?name=User&background=random"; 
        
        await ref.read(apiServiceProvider).updateProfile(profilePhotoUrl: fakeUrl);
        ref.invalidate(userProfileProvider);

        if (!context.mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Photo de profil mise à jour')),
        );
      } catch (e) {
        if (!context.mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e, fallback: 'Erreur lors de l\'envoi de la photo.'))),
        );
      }
    }
  }

  Widget _buildTrustScoreCard(BuildContext context, double score) {
    Color scoreColor;
    String scoreLabel;
    
    if (score >= 80) {
      scoreColor = Colors.green;
      scoreLabel = 'Excellent';
    } else if (score >= 60) {
      scoreColor = Colors.orange;
      scoreLabel = 'Bon';
    } else {
      scoreColor = Colors.red;
      scoreLabel = 'À améliorer';
    }

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Score de Confiance',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: scoreColor.withAlpha(26),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          scoreLabel,
                          style: TextStyle(
                            color: scoreColor,
                            fontWeight: FontWeight.bold,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  Stack(
                    alignment: Alignment.center,
                    children: [
                      SizedBox(
                        width: 70,
                        height: 70,
                        child: CircularProgressIndicator(
                          value: score / 100,
                          strokeWidth: 8,
                          backgroundColor: Colors.grey.shade200,
                          valueColor: AlwaysStoppedAnimation<Color>(scoreColor),
                        ),
                      ),
                      Text(
                        '${score.toInt()}%',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: scoreColor,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Votre score reflète votre fiabilité dans les tontines. '
                'Payez à temps pour le maintenir élevé !',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStatsSection(BuildContext context, Map<String, dynamic> user) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(
        children: [
          Expanded(
            child: _buildStatCard(
              context,
              icon: Icons.groups,
              value: '${user['total_tontines'] ?? 0}',
              label: 'Tontines actives',
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: _buildStatCard(
              context,
              icon: Icons.check_circle,
              value: '${user['completed_cycles'] ?? 0}',
              label: 'Cycles complétés',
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
              title: 'Historique des transactions',
              onTap: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (context) => const TransactionHistoryScreen()),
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
              icon: Icons.help_outline,
              title: 'Aide & Support',
              onTap: () {
                showDialog(
                  context: context,
                  builder: (context) => AlertDialog(
                    title: const Text('Aide & Support'),
                    content: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Besoin d\'aide avec Likelemba ?'),
                        const SizedBox(height: 16),
                        const Text('Contactez-nous :'),
                        InkWell(
                          onTap: () => launchUrl(Uri.parse('mailto:likelemba.rdc@gmail.com')),
                          child: const Text(
                            '📧 likelemba.rdc@gmail.com',
                            style: TextStyle(color: Colors.blue, decoration: TextDecoration.underline),
                          ),
                        ),
                        const SizedBox(height: 8),
                        InkWell(
                          onTap: () => launchUrl(Uri.parse('tel:+243815012462')),
                          child: const Text(
                            '📞 +243 815 012 462',
                            style: TextStyle(color: Colors.blue, decoration: TextDecoration.underline),
                          ),
                        ),
                      ],
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(context),
                        child: const Text('Fermer'),
                      ),
                    ],
                  ),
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
                  onPressed: () {
                    Navigator.pop(context);
                    // Déconnexion réelle
                    ref.read(apiServiceProvider).logout();
                    context.goNamed('login');
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.red,
                  ),
                  child: const Text('Déconnexion'),
                ),
              ],
            ),
          );
        },
        icon: const Icon(Icons.logout, color: Colors.red),
        label: const Text(
          'Se déconnecter',
          style: TextStyle(color: Colors.red),
        ),
        style: OutlinedButton.styleFrom(
          side: const BorderSide(color: Colors.red),
          padding: const EdgeInsets.symmetric(vertical: 12),
          minimumSize: const Size(double.infinity, 48),
        ),
      ),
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
              'Likelemba agit en tant que prestataire technique, pas une banque ni un émetteur de monnaie électronique. '
              'Les tontines sont gérées par les membres eux-mêmes, qui restent responsables de leurs engagements. '
              'Le service est gratuit pour les groupes de 4 membres ou moins ; '
              'une commission de 2% est prélevée sur le pot au moment du versement pour les groupes de 5 membres ou plus.',
              style: TextStyle(fontSize: 14),
            ),
            const SizedBox(height: 20),
            const Divider(),
            const SizedBox(height: 10),
            const Text(
              'Pour consulter la version complète et détaillée, veuillez visiter notre site web officiel :',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 8),
            InkWell(
              onTap: () => _launchURL('https://likelemba-7au3.onrender.com/legal/cgu.html'),
              child: const Text(
                'likelemba-7au3.onrender.com/legal/cgu.html',
                style: TextStyle(
                  color: Colors.blue,
                  decoration: TextDecoration.underline,
                  fontSize: 13,
                ),
              ),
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

  Future<void> _launchURL(String url) async {
    final uri = Uri.parse(url);
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      throw Exception('Could not launch $url');
    }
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
            const Text(
              'LIKELEMBA',
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, letterSpacing: 2),
            ),
            const Text(
              'Version 1.0.0',
              style: TextStyle(color: Colors.grey, fontSize: 12),
            ),
            const SizedBox(height: 20),
            const Text(
              'Digitalisez vos groupes de solidarité. Gérez vos cotisations et recevez vos pots directement sur votre Mobile Money.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14),
            ),
            const SizedBox(height: 20),
            const Text(
              'La confiance au coeur de vos tontines.',
              style: TextStyle(fontStyle: FontStyle.italic, color: Colors.green),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            const Divider(),
            const SizedBox(height: 10),
            TextButton.icon(
              onPressed: () => _launchURL('https://likelemba-7au3.onrender.com'),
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

  Future<void> _launchURL(String url) async {
    final uri = Uri.parse(url);
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      throw Exception('Could not launch $url');
    }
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
            ),
            TextField(
              controller: _newPinController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Nouveau PIN (6 chiffres)'),
              keyboardType: TextInputType.number,
              maxLength: 6,
            ),
            TextField(
              controller: _confirmPinController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Confirmer le nouveau PIN'),
              keyboardType: TextInputType.number,
              maxLength: 6,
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

class NotificationSettingsDialog extends StatefulWidget {
  const NotificationSettingsDialog({super.key});

  @override
  State<NotificationSettingsDialog> createState() => _NotificationSettingsDialogState();
}

class _NotificationSettingsDialogState extends State<NotificationSettingsDialog> {
  bool _smsEnabled = true;
  bool _pushEnabled = true;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Paramètres de notifications'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SwitchListTile(
            title: const Text('SMS'),
            value: _smsEnabled,
            onChanged: (val) => setState(() => _smsEnabled = val),
          ),
          SwitchListTile(
            title: const Text('Push Notifications'),
            value: _pushEnabled,
            onChanged: (val) => setState(() => _pushEnabled = val),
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

class TransactionHistoryScreen extends ConsumerStatefulWidget {
  const TransactionHistoryScreen({super.key});

  @override
  ConsumerState<TransactionHistoryScreen> createState() => _TransactionHistoryScreenState();
}

class _TransactionHistoryScreenState extends ConsumerState<TransactionHistoryScreen> {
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

  static String _txTitle(dynamic tx) {
    return tx['type'] == 'CONTRIBUTION'
        ? 'Cotisation - ${tx['cycle']?['tontine']?['name'] ?? 'Tontine'}'
        : 'Versement Pot - ${tx['cycle']?['tontine']?['name'] ?? 'Tontine'}';
  }

  List _filterBySearch(List transactions) {
    if (_search.isEmpty) return transactions;
    final query = _search.toLowerCase();
    return transactions.where((tx) => _txTitle(tx).toLowerCase().contains(query)).toList();
  }

  static List<Map<String, dynamic>> _formatForPdf(List transactions) {
    return transactions.map((tx) {
      return {
        'title': _txTitle(tx),
        'amount': double.tryParse(tx['amount'].toString()) ?? 0.0,
        'date': tx['created_at'].toString().split('T')[0],
        'status': tx['status'],
        'currency': tx['currency'],
      };
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(userProfileProvider);
    final resultAsync = ref.watch(transactionsByYearProvider(_year));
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
            : const Text('Historique'),
        actions: [
          IconButton(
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
            tooltip: 'Filtrer / archiver par année',
            onSelected: (value) => setState(() => _year = value),
            itemBuilder: (context) => [
              const PopupMenuItem(value: null, child: Text('Toutes les années')),
              for (int y = currentYear; y >= currentYear - 5; y--)
                PopupMenuItem(value: y, child: Text('$y')),
            ],
          ),
          IconButton(
            icon: const Icon(Icons.picture_as_pdf),
            tooltip: _year == null
                ? 'Télécharger le relevé PDF complet'
                : 'Télécharger le relevé PDF de $_year (archivage)',
            onPressed: resultAsync.when(
              data: (result) => () {
                final transactions = _filterBySearch(result['data'] as List);
                final userName = userAsync.when(
                  data: (user) => user['full_name'] as String? ?? 'Utilisateur',
                  loading: () => 'Utilisateur',
                  error: (_, __) => 'Utilisateur',
                );
                final phoneNumber = userAsync.when(
                  data: (user) => user['phone_number'] as String? ?? 'Non renseigné',
                  loading: () => 'Chargement...',
                  error: (_, __) => 'Erreur',
                );

                PdfService.generateAndPrintHistory(
                  userName,
                  phoneNumber,
                  _formatForPdf(transactions),
                );
              },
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
                final transactions = _filterBySearch(result['data'] as List);
                if (transactions.isEmpty) {
                  return const Center(child: Text('Aucune transaction trouvée'));
                }
                return ListView.separated(
                  itemCount: transactions.length,
                  separatorBuilder: (context, index) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final tx = transactions[index];
                    final isCredit = tx['type'] == 'PAYOUT';

                    return ListTile(
                      leading: Icon(
                        isCredit ? Icons.arrow_downward : Icons.arrow_upward,
                        color: isCredit ? Colors.green : Colors.red,
                      ),
                      title: Text(_txTitle(tx)),
                      subtitle: Text(tx['created_at'].toString().split('T')[0]),
                      trailing: Text(
                        formatSignedMoney(tx['amount'], tx['currency'] as String?, isCredit: isCredit),
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: isCredit ? Colors.green : Colors.red,
                        ),
                      ),
                    );
                  },
                );
              },
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, stack) => Center(child: Text('Erreur: $err')),
            ),
          ),
        ],
      ),
    );
  }
}
