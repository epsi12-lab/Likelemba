import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../services/api_service.dart';
import '../../providers/user_provider.dart';
import '../../providers/tontine_provider.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/reliability.dart';
import '../tontine/to_review_screen.dart';
import '../profile/profile_screen.dart' show DeclarationHistoryScreen;

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(userProfileProvider);
    final tontinesAsync = ref.watch(userTontinesProvider);

    return Scaffold(
      appBar: AppBar(
        leading: Padding(
          padding: const EdgeInsets.only(left: 16.0, top: 8.0, bottom: 8.0),
          child: Image.asset('assets/images/logo_icon.png'),
        ),
        title: const Text('Likelemba'),
        actions: [
          IconButton(
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => const NotificationsScreen()),
              );
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(userProfileProvider);
          ref.invalidate(userTontinesProvider);
          ref.invalidate(toReviewProvider);
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Carte de bienvenue
              userAsync.when(
                data: (user) => _buildWelcomeCard(context, user),
                loading: () => const Card(child: Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))),
                error: (err, _) => _buildWelcomeCard(context, {'full_name': 'Utilisateur'}),
              ),
              const SizedBox(height: 16),

              // Versements qui attendent ma décision
              const ToReviewBanner(),
              const SizedBox(height: 8),

              // Statistiques rapides
              tontinesAsync.when(
                data: (tontines) => _buildQuickStats(context, tontines, userAsync.value?['id'] ?? ''),
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (err, _) => _buildQuickStats(context, [], ''),
              ),
              const SizedBox(height: 24),
              
              // Actions rapides
              Text(
                'Actions rapides',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              _buildQuickActions(context),
              const SizedBox(height: 24),
              
              // Tontines actives
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Mes tontines actives',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  TextButton(
                    onPressed: () => context.goNamed('tontines'),
                    child: const Text('Voir tout'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              tontinesAsync.when(
                data: (tontines) => _buildActiveTontines(context, tontines),
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (err, _) => const Center(child: Text('Erreur lors du chargement')),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildWelcomeCard(BuildContext context, Map<String, dynamic> user) {
    final name = user['full_name'] ?? 'Utilisateur';
    final reliability = Reliability.fromJson(user['reliability']);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Row(
          children: [
            CircleAvatar(
              radius: 30,
              backgroundColor: Theme.of(context).colorScheme.primary,
              child: Text(
                name.substring(0, 1).toUpperCase(),
                style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Bonjour, $name !',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(
                        Icons.schedule,
                        size: 16,
                        color: reliability.color(Theme.of(context).colorScheme),
                      ),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          reliability.label,
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildQuickStats(BuildContext context, List<dynamic> tontines, String currentUserId) {
    int activeTontinesCount = 0;
    Map<String, double> toPayMap = {};
    Map<String, double> toReceiveMap = {};

    for (var tontine in tontines) {
      if (tontine['status'] == 'ACTIVE') {
        activeTontinesCount++;
        final amount = double.tryParse(tontine['amount_per_member'].toString()) ?? 0.0;
        final currency = tontine['currency'] as String? ?? 'USD';
        final cycles = tontine['cycles'] as List? ?? [];
        final activeCycle = cycles.firstWhere(
          (c) => (c['status'] == 'ACTIVE' || c['status'] == 'DELAYED') && c['closed_at'] == null,
          orElse: () => null,
        );
        if (activeCycle != null) {
          final beneficiaryId = activeCycle['beneficiary_id'] ?? activeCycle['beneficiary']?['id'];
          if (beneficiaryId == currentUserId) {
             // Le bénéficiaire reçoit la cotisation de tous les AUTRES membres.
             final memberCount = (tontine['member_count'] as num?)?.toInt() ?? 0;
             final contributors = memberCount > 0 ? memberCount - 1 : 0;
             toReceiveMap[currency] = (toReceiveMap[currency] ?? 0) + (amount * contributors);
          } else {
             toPayMap[currency] = (toPayMap[currency] ?? 0) + amount;
          }
        }
      }
    }
    String formatTotal(Map<String, double> map) {
      if (map.isEmpty) return '---';
      return map.entries.map((e) => formatMoney(e.value, e.key)).join('\n');
    }
    return Row(children: [
      Expanded(child: _buildStatCard(context, icon: Icons.groups, label: 'Tontines', value: '$activeTontinesCount', color: Colors.blue, onTap: () => context.goNamed('tontines'),)),
      const SizedBox(width: 12),
      Expanded(child: _buildStatCard(context, icon: Icons.payments, label: 'À verser', value: formatTotal(toPayMap), color: Colors.orange, onTap: () => context.goNamed('tontines'))),
      const SizedBox(width: 12),
      Expanded(child: _buildStatCard(context, icon: Icons.account_balance_wallet, label: 'À recevoir', value: formatTotal(toReceiveMap), color: Colors.green, onTap: () => context.goNamed('tontines'))),
    ]);
  }

  Widget _buildStatCard(
    BuildContext context, {
    required IconData icon,
    required String label,
    required String value,
    required Color color,
    VoidCallback? onTap,
  }) {
    return Card(
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              Icon(icon, color: color, size: 28),
              const SizedBox(height: 8),
              Text(
                value,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
              ),
              Text(
                label,
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildQuickActions(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _buildActionButton(
            context,
            icon: Icons.add_circle_outline,
            label: 'Créer une tontine',
            onTap: () => context.goNamed('create-tontine'),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildActionButton(
            context,
            icon: Icons.group_add_outlined,
            label: 'Rejoindre',
            onTap: () {
              showDialog(
                context: context,
                builder: (context) => const JoinTontineDialog(),
              );
            },
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildActionButton(
            context,
            icon: Icons.receipt_long_outlined,
            label: 'Mes versements',
            onTap: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => const DeclarationHistoryScreen()),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildActionButton(
    BuildContext context, {
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
          child: Column(
            children: [
              Icon(
                icon,
                color: Theme.of(context).colorScheme.primary,
                size: 28,
              ),
              const SizedBox(height: 8),
              Text(
                label,
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildActiveTontines(BuildContext context, List<dynamic> tontines) {
    final activeTontines = tontines.where((t) => t['status'] == 'ACTIVE').take(3).toList();

    if (activeTontines.isEmpty) {
      return const Center(child: Text('Aucune tontine active'));
    }

    return Column(
      children: activeTontines.map((tontine) {
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: Theme.of(context).colorScheme.primaryContainer,
              child: Icon(
                Icons.groups,
                color: Theme.of(context).colorScheme.primary,
              ),
            ),
            title: Text(tontine['name'] as String),
            subtitle: Text(
              '${formatMoney(tontine['amount_per_member'], tontine['currency'] as String?)}/tour • ${tontine['frequency']}',
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.goNamed('tontine-detail', pathParameters: {'id': tontine['id'] as String}),
          ),
        );
      }).toList(),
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
              hintText: 'EX: LIK-XXXX',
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

              await ref.read(apiServiceProvider).joinTontine(code);
              if (context.mounted) {
                Navigator.pop(context);
                ref.invalidate(userTontinesProvider);
                ref.invalidate(tontineListProvider);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Demande d\'adhésion envoyée !')),
                );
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
            Text('Cotisation : $amount (${preview['frequency']})'),
            Text('Membres actuels : ${preview['member_count']}'),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Annuler')),
          ElevatedButton(onPressed: () => Navigator.pop(context, true), child: const Text('Confirmer')),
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

class NotificationsScreen extends StatelessWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final notifications = [];

    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: notifications.isEmpty
          ? const Center(child: Text('Aucune notification'))
          : ListView.builder(
              itemCount: notifications.length,
              itemBuilder: (context, index) {
                final notif = notifications[index];
                return ListTile(
                  leading: CircleAvatar(
                    backgroundColor: (notif['isRead'] as bool)
                        ? Colors.grey.shade200
                        : Theme.of(context).colorScheme.primaryContainer,
                    child: Icon(
                      Icons.notifications,
                      color: (notif['isRead'] as bool)
                          ? Colors.grey
                          : Theme.of(context).colorScheme.primary,
                    ),
                  ),
                  title: Text(
                    notif['title'] as String,
                    style: TextStyle(
                      fontWeight: (notif['isRead'] as bool)
                          ? FontWeight.normal
                          : FontWeight.bold,
                    ),
                  ),
                  subtitle: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(notif['body'] as String),
                      const SizedBox(height: 4),
                      Text(
                        notif['time'] as String,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                  onTap: () {
                    // Marquer comme lu
                  },
                );
              },
            ),
    );
  }
}
