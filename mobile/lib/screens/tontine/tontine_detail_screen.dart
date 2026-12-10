import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:intl/intl.dart';
import '../../services/pdf_service.dart';
import '../../providers/user_provider.dart';
import '../../providers/tontine_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';

class TontineDetailScreen extends ConsumerWidget {
  final String tontineId;

  const TontineDetailScreen({super.key, required this.tontineId});

  void _showReceiptDialog(BuildContext context, Map<String, dynamic> user, Map<String, dynamic> tx, String tontineName) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Paiement réussi'),
        content: const Text('Voulez-vous télécharger le reçu de votre transaction ?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Plus tard'),
          ),
          ElevatedButton.icon(
            onPressed: () {
              Navigator.pop(context);
              PdfService.generateAndPrintReceipt(
                userName: user['full_name'] ?? 'Utilisateur',
                phoneNumber: user['phone_number'] ?? '',
                transactionId: tx['id']?.toString().substring(0, 8).toUpperCase() ?? 'N/A',
                amount: (tx['amount'] as num).toDouble(),
                currency: tx['currency'] ?? 'USD',
                type: 'Cotisation',
                date: DateFormat('dd/MM/yyyy HH:mm').format(DateTime.now()),
                description: 'Cotisation pour la tontine $tontineName',
              );
            },
            icon: const Icon(Icons.download),
            label: const Text('Télécharger le reçu'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontineAsync = ref.watch(tontineDetailsProvider(tontineId));
    final userProfile = ref.watch(userProfileProvider).value;

    return Scaffold(
      appBar: AppBar(
        title: tontineAsync.when(
          data: (tontine) => Text(tontine['name'] as String),
          loading: () => const Text('Chargement...'),
          error: (_, __) => const Text('Erreur'),
        ),
        actions: [
          tontineAsync.when(
            data: (tontine) {
              final isCreator = tontine['creator_id'] == userProfile?['id'];
              return IconButton(
                icon: const Icon(Icons.settings),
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
          final members = (tontine['members'] as List? ?? []);
          final isCreator = tontine['creator_id'] == userProfile?['id'];
          final activeCycle = (tontine['cycles'] as List?)?.firstWhere(
            (c) => c['status'] == 'ACTIVE',
            orElse: () => null,
          ) as Map<String, dynamic>?;
          final transactions = (tontine['transactions'] as List? ?? []);
          final paidUserIds = activeCycle == null
              ? <String>{}
              : transactions
                  .where((tx) =>
                      tx['cycle_id'] == activeCycle['id'] &&
                      tx['type'] == 'CONTRIBUTION' &&
                      tx['status'] != 'FAILED')
                  .map((tx) => tx['user_id'] as String)
                  .toSet();
          return SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // En-tête avec infos principales
                _buildHeader(context, tontine),

                // Progression du cycle (Placeholder car besoin d'endpoint cycles)
                _buildCycleProgress(context, tontine),

                // Liste des membres
                _buildMembersList(
                  context,
                  members,
                  tontineId: tontineId,
                  ref: ref,
                  isCreator: isCreator,
                  activeCycle: activeCycle,
                  paidUserIds: paidUserIds,
                ),

                // Historique des transactions (Placeholder)
                _buildTransactionHistory(context, tontine),
              ],
            ),
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('Erreur: $error'),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => ref.invalidate(tontineDetailsProvider(tontineId)),
                child: const Text('Réessayer'),
              ),
            ],
          ),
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
    return Container(
      padding: const EdgeInsets.all(20),
      color: Theme.of(context).colorScheme.primaryContainer.withAlpha(77),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _buildHeaderStat(
                context,
                label: 'Cotisation',
                value: formatMoney(tontine['amount_per_member'], tontine['currency'] as String?),
                icon: tontine['currency'] == 'CDF' ? Icons.money : Icons.attach_money,
              ),
              _buildHeaderStat(
                context,
                label: 'Fréquence',
                value: tontine['frequency'] as String,
                icon: Icons.calendar_today,
              ),
              _buildHeaderStat(
                context,
                label: 'Status',
                value: tontine['status'] as String,
                icon: Icons.info_outline,
              ),
            ],
          ),
          if (tontine['description'] != null) ...[
            const SizedBox(height: 16),
            Text(
              tontine['description'] as String,
              style: Theme.of(context).textTheme.bodyMedium,
              textAlign: TextAlign.center,
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildHeaderStat(
    BuildContext context, {
    required String label,
    required String value,
    required IconData icon,
  }) {
    return Column(
      children: [
        Icon(icon, color: Theme.of(context).colorScheme.primary),
        const SizedBox(height: 4),
        Text(
          value,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
        ),
        Text(
          label,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }

  Widget _buildCycleProgress(BuildContext context, Map<String, dynamic> tontine) {
    final members = (tontine['members'] as List?) ?? [];
    final cycles = (tontine['cycles'] as List?) ?? [];
    final total = members.length;
    final current = cycles.length;

    if (tontine['status'] == 'PENDING' || total == 0) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(Icons.hourglass_empty, color: Colors.grey.shade600),
                const SizedBox(width: 12),
                const Expanded(child: Text('La rotation démarrera une fois la tontine lancée.')),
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
                  backgroundColor: Colors.grey.shade200,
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

  Widget _buildMembersList(
    BuildContext context,
    List<dynamic> members, {
    String? tontineId,
    WidgetRef? ref,
    bool isCreator = false,
    Map<String, dynamic>? activeCycle,
    Set<String> paidUserIds = const {},
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Membres (${members.length})',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 12),
          ...members.map((member) => _buildMemberTile(
                context,
                member as Map<String, dynamic>,
                tontineId: tontineId,
                ref: ref,
                isCreator: isCreator,
                activeCycle: activeCycle,
                hasPaid: paidUserIds.contains(member['user_id']),
              )),
        ],
      ),
    );
  }

  Widget _buildMemberTile(
    BuildContext context,
    Map<String, dynamic> membership, {
    String? tontineId,
    WidgetRef? ref,
    bool isCreator = false,
    Map<String, dynamic>? activeCycle,
    bool hasPaid = false,
  }) {
    final user = membership['user'] as Map<String, dynamic>?;
    final name = user?['full_name'] ?? 'Inconnu';
    final position = membership['position'] ?? 0;
    final role = membership['role'] as String;
    final isActive = membership['is_active'] ?? true;
    final photoUrl = user?['profile_photo_url'] as String?;
    final isBeneficiary = activeCycle != null && activeCycle['beneficiary']?['id'] == membership['user_id'];

    String statusLabel;
    Color statusColor;
    if (!isActive) {
      statusLabel = 'Désactivé';
      statusColor = Colors.grey;
    } else if (activeCycle == null) {
      statusLabel = 'Membre actif';
      statusColor = Colors.green;
    } else if (isBeneficiary) {
      statusLabel = 'Bénéficiaire de ce cycle';
      statusColor = Colors.amber.shade800;
    } else if (hasPaid) {
      statusLabel = 'A cotisé ✓';
      statusColor = Colors.green;
    } else {
      statusLabel = 'En attente de cotisation';
      statusColor = Colors.orange;
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: role == 'ADMIN'
              ? Colors.amber.shade100
              : Theme.of(context).colorScheme.primaryContainer,
          backgroundImage: photoUrl != null ? NetworkImage(photoUrl) : null,
          child: photoUrl == null
              ? Text(
                  '$position',
                  style: TextStyle(
                    color: role == 'ADMIN'
                        ? Colors.amber.shade800
                        : Theme.of(context).colorScheme.primary,
                    fontWeight: FontWeight.bold,
                  ),
                )
              : null,
        ),
        title: Row(
          children: [
            Text(name),
            if (role == 'ADMIN') ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.amber,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Text(
                  'Admin',
                  style: TextStyle(fontSize: 10, color: Colors.white),
                ),
              ),
            ],
          ],
        ),
        subtitle: Text(statusLabel, style: TextStyle(color: statusColor)),
        trailing: (tontineId != null && ref != null && role != 'ADMIN' && isCreator)
          ? IconButton(
              icon: const Icon(Icons.person_remove, color: Colors.red, size: 20),
              onPressed: () => _showRemoveMemberDialog(context, ref, tontineId, user?['id'], name),
            )
          : Icon(
              isActive ? Icons.check_circle : Icons.pause_circle_filled,
              color: isActive ? Colors.green : Colors.grey,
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
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
            child: const Text('Retirer'),
          ),
        ],
      ),
    );
  }

  Widget _buildTransactionHistory(BuildContext context, Map<String, dynamic> tontine) {
    final transactions = (tontine['transactions'] as List? ?? []);
    final currency = tontine['currency'] as String? ?? 'USD';
    
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Historique',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              TextButton(
                onPressed: () {
                  context.push('/profile/history');
                },
                child: const Text('Voir tout'),
              ),
            ],
          ),
          Card(
            child: transactions.isEmpty
                ? const Padding(
                    padding: EdgeInsets.all(16.0),
                    child: Center(child: Text('Aucune transaction pour le moment')),
                  )
                : Column(
                    children: [
                      ...transactions.take(3).map((tx) {
                        final amount = double.tryParse(tx['amount'].toString()) ?? 0.0;
                        final isCredit = tx['type'] == 'PAYOUT';
                        final dateStr = tx['created_at'].toString().split('T')[0];
                        
                        return Column(
                          children: [
                            _buildTransactionTile(
                              context,
                              type: tx['type'] == 'CONTRIBUTION' ? 'Cotisation' : 'Pot reçu',
                              amount: amount,
                              date: dateStr,
                              isIncoming: isCredit,
                              currency: currency,
                            ),
                            if (tx != transactions.take(3).last) const Divider(height: 1),
                          ],
                        );
                      }),
                    ],
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildTransactionTile(
    BuildContext context, {
    required String type,
    required double amount,
    required String date,
    required bool isIncoming,
    String currency = 'USD',
  }) {
    return ListTile(
      leading: CircleAvatar(
        backgroundColor: isIncoming ? Colors.green.shade100 : Colors.red.shade100,
        child: Icon(
          isIncoming ? Icons.arrow_downward : Icons.arrow_upward,
          color: isIncoming ? Colors.green : Colors.red,
        ),
      ),
      title: Text(type),
      subtitle: Text(date),
      trailing: Text(
        formatSignedMoney(amount, currency, isCredit: isIncoming),
        style: TextStyle(
          color: isIncoming ? Colors.green : Colors.red,
          fontWeight: FontWeight.bold,
          fontSize: 16,
        ),
      ),
    );
  }

  Widget _buildBottomActions(BuildContext context, WidgetRef ref, Map<String, dynamic> tontine) {
    final status = tontine['status'] as String;
    final isPending = status == 'PENDING';
    final userProfile = ref.read(userProfileProvider).value;
    final isCreator = tontine['creator_id'] == userProfile?['id'];

    // Récupérer le cycle actif
    final activeCycle = (tontine['cycles'] as List?)?.firstWhere((c) => c['status'] == 'ACTIVE', orElse: () => null);
    final isBeneficiary = activeCycle != null && activeCycle['beneficiary']?['id'] == userProfile?['id'];

    final transactions = (tontine['transactions'] as List? ?? []);
    final memberCount = (tontine['members'] as List? ?? []).length;
    final expectedContributors = (memberCount - 1).clamp(0, memberCount);
    int contributorsPaid = 0;
    bool currentUserPaid = false;
    if (activeCycle != null) {
      final successfulPayers = transactions
          .where((tx) =>
              tx['cycle_id'] == activeCycle['id'] &&
              tx['type'] == 'CONTRIBUTION' &&
              tx['status'] != 'FAILED')
          .map((tx) => tx['user_id'])
          .toSet();
      contributorsPaid = successfulPayers.length;
      currentUserPaid = successfulPayers.contains(userProfile?['id']);
    }
    final allContributorsPaid = contributorsPaid >= expectedContributors;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withAlpha(26),
            blurRadius: 10,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () {
                    showModalBottomSheet(
                      context: context,
                      isScrollControlled: true,
                      builder: (context) => CycleDetailsSheet(tontine: tontine),
                    );
                  },
                  icon: const Icon(Icons.info_outline),
                  label: const Text('Détails'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 2,
                child: isPending
                    ? (isCreator
                        ? ElevatedButton.icon(
                            onPressed: () => _showStartTontineDialog(context, tontine),
                            icon: const Icon(Icons.play_arrow),
                            label: const Text('Démarrer la tontine'),
                            style: ElevatedButton.styleFrom(backgroundColor: Colors.green, foregroundColor: Colors.white),
                          )
                        : const Center(child: Text('En attente du démarrage', style: TextStyle(fontStyle: FontStyle.italic))))
                    : (isBeneficiary
                        ? Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.green.shade50,
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: Colors.green.shade200),
                            ),
                            child: const Text("Vous êtes le bénéficiaire 🎉", textAlign: TextAlign.center, style: TextStyle(color: Colors.green, fontWeight: FontWeight.bold))
                          )
                        : currentUserPaid
                            ? Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color: Colors.green.shade50,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: Colors.green.shade200),
                                ),
                                child: const Text('Cotisation déjà versée ✓', textAlign: TextAlign.center, style: TextStyle(color: Colors.green, fontWeight: FontWeight.bold)),
                              )
                            : ElevatedButton.icon(
                                onPressed: () => _showPaymentDialog(context, tontine),
                                icon: const Icon(Icons.payment),
                                label: const Text('Payer ma cotisation'),
                              )
                      ),
              ),
            ],
          ),
          if (!isPending && isCreator && activeCycle != null) ...[
            const SizedBox(height: 12),
            if (allContributorsPaid)
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed: () => _showPayoutDialog(context, tontine, activeCycle as Map<String, dynamic>),
                  icon: const Icon(Icons.account_balance_wallet),
                  label: const Text('Verser le pot au bénéficiaire'),
                ),
              )
            else
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.orange.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.orange.shade200),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'En attente des cotisations ($contributorsPaid/$expectedContributors membres)',
                      style: TextStyle(color: Colors.orange.shade800, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: LinearProgressIndicator(
                        value: expectedContributors == 0 ? 1.0 : contributorsPaid / expectedContributors,
                        minHeight: 8,
                        backgroundColor: Colors.orange.shade100,
                        valueColor: AlwaysStoppedAnimation<Color>(Colors.orange.shade700),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Le versement au bénéficiaire sera possible une fois que tous les membres auront cotisé.',
                      style: TextStyle(color: Colors.orange.shade800, fontSize: 12),
                    ),
                  ],
                ),
              ),
          ],
        ],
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

  void _showPaymentDialog(BuildContext context, Map<String, dynamic> tontine) {
    final amount = double.tryParse(tontine['amount_per_member'].toString()) ?? 0.0;
    final currency = tontine['currency'] as String? ?? 'USD';
    final TextEditingController pinController = TextEditingController();

    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Confirmer le paiement'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Vous allez payer votre cotisation pour "${tontine['name']}".'),
            const SizedBox(height: 16),
            Text(
              formatMoney(amount, currency),
              style: const TextStyle(fontSize: 32, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: pinController,
              obscureText: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(
                labelText: 'Entrez votre PIN pour valider',
                border: OutlineInputBorder(),
                counterText: '',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Annuler'),
          ),
          Consumer(
            builder: (context, ref, _) => ElevatedButton(
              onPressed: () async {
                final pin = pinController.text;
                if (pin.length < 4) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Veuillez entrer un code PIN valide')),
                  );
                  return;
                }

                try {
                  // Récupérer le cycle actuel (le premier actif ou le plus récent)
                  final cycles = tontine['cycles'] as List?;
                  if (cycles == null || cycles.isEmpty) {
                    throw 'Aucun cycle actif trouvé pour cette tontine.';
                  }
                  
                  final currentCycle = cycles.firstWhere(
                    (c) => c['status'] == 'ACTIVE',
                    orElse: () => cycles.first,
                  );

                  final userProfile = ref.read(userProfileProvider).value;
                  final phoneNumber = userProfile?['phone_number'];

                  if (phoneNumber == null) {
                    throw 'Impossible de récupérer votre numéro de téléphone.';
                  }

                  final result = await ref.read(apiServiceProvider).initiateContribution(
                    cycleId: currentCycle['id'],
                    amount: amount,
                    phoneNumber: phoneNumber,
                    pin: pin,
                  );

                  if (context.mounted) {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(result['message'] ?? 'Paiement initié avec succès !'),
                        backgroundColor: Colors.green,
                      ),
                    );

                    // Proposer le reçu PDF
                    final userProfileData = ref.read(userProfileProvider).value;
                    if (userProfileData != null && result['transaction'] != null) {
                      _showReceiptDialog(context, userProfileData, result['transaction'], tontine['name']);
                    }

                    // Rafraîchir les détails pour voir la transaction apparaître
                    ref.invalidate(tontineDetailsProvider(tontine['id']));
                  }
                } catch (e) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(apiErrorMessage(e, fallback: 'Erreur lors du paiement.')),
                        backgroundColor: Colors.red,
                      ),
                    );
                  }
                }
              },
              child: const Text('Confirmer'),
            ),
          ),
        ],
      ),
    );
  }

  void _showPayoutDialog(BuildContext context, Map<String, dynamic> tontine, Map<String, dynamic> activeCycle) {
    final beneficiaryName = activeCycle['beneficiary']?['full_name'] ?? 'le bénéficiaire';
    final TextEditingController pinController = TextEditingController();

    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Verser le pot'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Vous allez verser le pot de "${tontine['name']}" à $beneficiaryName.'),
            const SizedBox(height: 8),
            const Text(
              'Le montant exact (cotisations validées moins les frais) est calculé automatiquement par le serveur.',
              style: TextStyle(fontSize: 12, color: Colors.grey),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: pinController,
              obscureText: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(
                labelText: 'Entrez votre PIN pour valider',
                border: OutlineInputBorder(),
                counterText: '',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Annuler'),
          ),
          Consumer(
            builder: (context, ref, _) => ElevatedButton(
              onPressed: () async {
                final pin = pinController.text;
                if (pin.length < 4) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Veuillez entrer un code PIN valide')),
                  );
                  return;
                }

                try {
                  final result = await ref.read(apiServiceProvider).initiatePayout(
                        cycleId: activeCycle['id'],
                        pin: pin,
                      );

                  if (context.mounted) {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(result['message'] ?? 'Versement initié avec succès !'),
                        backgroundColor: Colors.green,
                      ),
                    );

                    ref.invalidate(tontineDetailsProvider(tontine['id']));
                  }
                } catch (e) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(apiErrorMessage(e, fallback: 'Erreur lors du versement.')),
                        backgroundColor: Colors.red,
                      ),
                    );
                  }
                }
              },
              child: const Text('Confirmer'),
            ),
          ),
        ],
      ),
    );
  }
}

/// Bilan des membres (score de confiance) affiché à l'admin juste avant de
/// démarrer la tontine, avec la possibilité de retirer un membre en qui il
/// n'a pas confiance avant que la rotation ne commence.
class PreStartCheckSheet extends ConsumerWidget {
  final Map<String, dynamic> tontine;
  const PreStartCheckSheet({super.key, required this.tontine});

  Color _scoreColor(num score) {
    if (score >= 80) return Colors.green;
    if (score >= 60) return Colors.orange;
    return Colors.red;
  }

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
              'Consultez le score de confiance de chacun. Vous pouvez encore retirer un membre maintenant ; ce sera impossible une fois la rotation lancée.',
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
                  final score = (user?['trust_score'] as num?) ?? 100;
                  return ListTile(
                    leading: CircleAvatar(
                      backgroundColor: _scoreColor(score).withAlpha(26),
                      child: Text('${score.toInt()}', style: TextStyle(color: _scoreColor(score), fontWeight: FontWeight.bold, fontSize: 12)),
                    ),
                    title: Text(name),
                    subtitle: Text(role == 'ADMIN' ? 'Administrateur' : 'Score de confiance : ${score.toInt()}%'),
                    trailing: role != 'ADMIN'
                        ? IconButton(
                            icon: const Icon(Icons.person_remove, color: Colors.red, size: 20),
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
                style: ElevatedButton.styleFrom(backgroundColor: Colors.green, foregroundColor: Colors.white, padding: const EdgeInsets.symmetric(vertical: 14)),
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
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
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
                  'Sinon, télécharge Likelemba ici : https://likelemba-7au3.onrender.com/download'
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
                leading: const Icon(Icons.person_remove, color: Colors.red),
                title: const Text('Gérer les membres', style: TextStyle(color: Colors.red)),
                onTap: () {
                   Navigator.pop(context);
                   ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Pour retirer un membre, utilisez le bouton de retrait dans la liste des membres.')));
                },
              ),
              const Divider(),
              ListTile(
                leading: Icon(Icons.close, color: tontine['status'] == 'ACTIVE' ? Colors.grey : Colors.red),
                title: Text('Clôturer la tontine', style: TextStyle(color: tontine['status'] == 'ACTIVE' ? Colors.grey : Colors.red)),
                onTap: () {
                  if (tontine['status'] == 'ACTIVE') {
                     Navigator.pop(context);
                     ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Impossible de clôturer une tontine active. Terminez d\'abord les cycles.')));
                  } else {
                    Navigator.pop(context);
                    _showDeleteDialog(context, ref, tontine);
                  }
                },
              ),
            ] else ...[
              ListTile(
                leading: const Icon(Icons.exit_to_app, color: Colors.red),
                title: const Text('Quitter la tontine', style: TextStyle(color: Colors.red)),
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
          'Si un cycle est en cours, vous devez déjà avoir cotisé et ne pas être le bénéficiaire actuel pour pouvoir partir.',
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
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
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
        title: const Text('Clôturer la tontine'),
        content: const Text('Voulez-vous vraiment clôturer cette tontine ? Cette action est irréversible.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ref.read(apiServiceProvider).deleteTontine(tontine['id']);
                if (context.mounted) {
                  Navigator.pop(dialogContext);
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Tontine clôturée avec succès.')));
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
                    SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de clôturer cette tontine.'))),
                  );
                }
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
            child: const Text('Clôturer'),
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

class CycleDetailsSheet extends StatelessWidget {
  final Map<String, dynamic> tontine;
  const CycleDetailsSheet({super.key, required this.tontine});

  @override
  Widget build(BuildContext context) {
    final currency = tontine['currency'] as String? ?? 'USD';
    
    // Tentative d'extraire les données du cycle actuel
    final currentCycle = tontine['cycles'] != null && (tontine['cycles'] as List).isNotEmpty
        ? (tontine['cycles'] as List).firstWhere((c) => c['status'] == 'ACTIVE', orElse: () => (tontine['cycles'] as List).last)
        : null;

    final startDate = currentCycle != null ? currentCycle['start_date'].toString().split('T')[0] : 'Non démarré';
    final endDate = currentCycle != null ? currentCycle['end_date'].toString().split('T')[0] : 'N/A';
    final beneficiary = currentCycle != null && currentCycle['beneficiary'] != null
        ? currentCycle['beneficiary']['full_name'] as String
        : 'À déterminer';
    
    final totalExpected = double.tryParse(tontine['amount_per_member'].toString()) ?? 0.0;
    final memberCount = (tontine['members'] as List? ?? []).length;
    // Le bénéficiaire ne cotise pas pour son propre tour : le pot attendu
    // est la somme des cotisations des AUTRES membres uniquement.
    final contributingMembers = (memberCount - 1).clamp(0, memberCount);
    final fullPot = totalExpected * contributingMembers;

    // Calcul simplifié du collecté basé sur les transactions de ce cycle
    double collected = 0;
    if (currentCycle != null && tontine['transactions'] != null) {
      for (var tx in (tontine['transactions'] as List)) {
        if (tx['cycle_id'] == currentCycle['id'] && tx['type'] == 'CONTRIBUTION' && tx['status'] == 'SUCCESS') {
          collected += double.tryParse(tx['amount'].toString()) ?? 0.0;
        }
      }
    }

    // Frais Likelemba : 2% au-delà de 4 membres (même seuil que le backend,
    // PaymentsService.FREE_MEMBER_THRESHOLD) — le seuil se base sur le
    // nombre TOTAL de membres de la tontine (bénéficiaire inclus), mais le
    // pourcentage s'applique lui sur le pot réellement collecté (sans le
    // bénéficiaire), exactement comme calculé côté serveur.
    final likelembaFee = memberCount > 4 ? fullPot * 0.02 : 0.0;
    final netAmount = fullPot - likelembaFee;

    return DraggableScrollableSheet(
      initialChildSize: 0.6,
      minChildSize: 0.4,
      maxChildSize: 0.9,
      expand: false,
      builder: (context, scrollController) => SingleChildScrollView(
        controller: scrollController,
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Détails du Cycle ${currentCycle != null ? currentCycle['number'] : (tontine['currentCycle'] ?? 1)}',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 16),
            _buildInfoRow('Date de début', startDate),
            _buildInfoRow('Date de fin prévue', endDate),
            _buildInfoRow('Bénéficiaire', beneficiary),
            const Divider(height: 32),
            Text(
              'Résumé financier',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            _buildFinancialRow('Total attendu (hors bénéficiaire)', formatMoney(fullPot, currency)),
            _buildFinancialRow('Total collecté', formatMoney(collected, currency)),
            _buildFinancialRow('Frais Likelemba', formatMoney(likelembaFee, currency)),
            const Divider(height: 8),
            _buildFinancialRow('Montant net à recevoir', formatMoney(netAmount, currency)),
            const SizedBox(height: 4),
            Text(
              'Hors frais éventuels de l\'opérateur mobile money, calculés au moment du versement.',
              style: TextStyle(fontSize: 11, color: Colors.grey.shade600, fontStyle: FontStyle.italic),
            ),
            const Divider(height: 32),
            const Text(
              'Note: Le pot sera versé automatiquement une fois que tous les membres auront cotisé.',
              style: TextStyle(fontStyle: FontStyle.italic, color: Colors.grey),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: Colors.grey)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }

  Widget _buildFinancialRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label),
          Text(value, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
        ],
      ),
    );
  }
}
