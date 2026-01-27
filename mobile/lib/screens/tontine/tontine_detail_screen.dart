import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class TontineDetailScreen extends ConsumerWidget {
  final String tontineId;

  const TontineDetailScreen({super.key, required this.tontineId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // TODO: Charger les données via provider
    final tontine = {
      'name': 'Famille Mbote',
      'description': 'Tontine familiale pour les projets communs',
      'amount': 50,
      'frequency': 'Hebdomadaire',
      'status': 'ACTIVE',
      'currentCycle': 3,
      'totalCycles': 8,
    };

    final members = [
      {'name': 'Jean Mukendi', 'position': 1, 'hasPaid': true, 'isCurrentBeneficiary': false},
      {'name': 'Marie Kabongo', 'position': 2, 'hasPaid': true, 'isCurrentBeneficiary': false},
      {'name': 'Pierre Mbuyi', 'position': 3, 'hasPaid': false, 'isCurrentBeneficiary': true},
      {'name': 'Sophie Lukusa', 'position': 4, 'hasPaid': true, 'isCurrentBeneficiary': false},
      {'name': 'Paul Tshimanga', 'position': 5, 'hasPaid': false, 'isCurrentBeneficiary': false},
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(tontine['name'] as String),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings),
            onPressed: () {
              // TODO: Paramètres de la tontine
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // En-tête avec infos principales
            _buildHeader(context, tontine),
            
            // Progression du cycle
            _buildCycleProgress(context, tontine),
            
            // Liste des membres
            _buildMembersList(context, members),
            
            // Historique des transactions
            _buildTransactionHistory(context),
          ],
        ),
      ),
      bottomNavigationBar: _buildBottomActions(context),
    );
  }

  Widget _buildHeader(BuildContext context, Map<String, dynamic> tontine) {
    return Container(
      padding: const EdgeInsets.all(20),
      color: Theme.of(context).colorScheme.primaryContainer.withOpacity(0.3),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _buildHeaderStat(
                context,
                label: 'Cotisation',
                value: '\$${tontine['amount']}',
                icon: Icons.attach_money,
              ),
              _buildHeaderStat(
                context,
                label: 'Fréquence',
                value: tontine['frequency'] as String,
                icon: Icons.calendar_today,
              ),
              _buildHeaderStat(
                context,
                label: 'Cycle',
                value: '${tontine['currentCycle']}/${tontine['totalCycles']}',
                icon: Icons.loop,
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
    final current = tontine['currentCycle'] as int;
    final total = tontine['totalCycles'] as int;
    final progress = current / total;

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

  Widget _buildMembersList(BuildContext context, List<Map<String, dynamic>> members) {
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
          ...members.map((member) => _buildMemberTile(context, member)),
        ],
      ),
    );
  }

  Widget _buildMemberTile(BuildContext context, Map<String, dynamic> member) {
    final hasPaid = member['hasPaid'] as bool;
    final isBeneficiary = member['isCurrentBeneficiary'] as bool;

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: isBeneficiary
              ? Colors.amber.shade100
              : Theme.of(context).colorScheme.primaryContainer,
          child: Text(
            '${member['position']}',
            style: TextStyle(
              color: isBeneficiary
                  ? Colors.amber.shade800
                  : Theme.of(context).colorScheme.primary,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        title: Row(
          children: [
            Text(member['name'] as String),
            if (isBeneficiary) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.amber,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Text(
                  'Bénéficiaire',
                  style: TextStyle(fontSize: 10, color: Colors.white),
                ),
              ),
            ],
          ],
        ),
        subtitle: Text(
          hasPaid ? 'A payé ce cycle' : 'En attente de paiement',
          style: TextStyle(
            color: hasPaid ? Colors.green : Colors.orange,
          ),
        ),
        trailing: Icon(
          hasPaid ? Icons.check_circle : Icons.pending,
          color: hasPaid ? Colors.green : Colors.orange,
        ),
      ),
    );
  }

  Widget _buildTransactionHistory(BuildContext context) {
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
                  // TODO: Voir tout l'historique
                },
                child: const Text('Voir tout'),
              ),
            ],
          ),
          Card(
            child: Column(
              children: [
                _buildTransactionTile(
                  context,
                  type: 'Cotisation',
                  amount: 50,
                  date: '25 Jan 2026',
                  isIncoming: false,
                ),
                const Divider(height: 1),
                _buildTransactionTile(
                  context,
                  type: 'Pot reçu',
                  amount: 400,
                  date: '18 Jan 2026',
                  isIncoming: true,
                ),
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
        '${isIncoming ? '+' : '-'}\$$amount',
        style: TextStyle(
          color: isIncoming ? Colors.green : Colors.red,
          fontWeight: FontWeight.bold,
          fontSize: 16,
        ),
      ),
    );
  }

  Widget _buildBottomActions(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.1),
            blurRadius: 10,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: OutlinedButton.icon(
              onPressed: () {
                // TODO: Voir les détails du cycle
              },
              icon: const Icon(Icons.info_outline),
              label: const Text('Détails'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            flex: 2,
            child: ElevatedButton.icon(
              onPressed: () {
                // TODO: Payer la cotisation
              },
              icon: const Icon(Icons.payment),
              label: const Text('Payer ma cotisation'),
            ),
          ),
        ],
      ),
    );
  }
}
