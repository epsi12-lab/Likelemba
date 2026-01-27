import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class TontineListScreen extends ConsumerWidget {
  const TontineListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // TODO: Remplacer par les vraies données via provider
    final tontines = [
      {
        'id': '1',
        'name': 'Famille Mbote',
        'members': 8,
        'amount': 50,
        'frequency': 'Hebdomadaire',
        'status': 'ACTIVE',
        'isAdmin': true,
      },
      {
        'id': '2',
        'name': 'Collègues Bureau',
        'members': 10,
        'amount': 100,
        'frequency': 'Mensuel',
        'status': 'ACTIVE',
        'isAdmin': false,
      },
      {
        'id': '3',
        'name': 'Amis Université',
        'members': 6,
        'amount': 25,
        'frequency': 'Hebdomadaire',
        'status': 'PENDING',
        'isAdmin': true,
      },
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Mes Tontines'),
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: tontines.length,
        itemBuilder: (context, index) {
          final tontine = tontines[index];
          return _buildTontineCard(context, tontine);
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.goNamed('create-tontine'),
        icon: const Icon(Icons.add),
        label: const Text('Créer'),
      ),
    );
  }

  Widget _buildTontineCard(BuildContext context, Map<String, dynamic> tontine) {
    final isActive = tontine['status'] == 'ACTIVE';
    final isAdmin = tontine['isAdmin'] as bool;

    return Card(
      margin: const EdgeInsets.only(bottom: 16),
      child: InkWell(
        onTap: () => context.goNamed(
          'tontine-detail',
          pathParameters: {'id': tontine['id'] as String},
        ),
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    backgroundColor: isActive
                        ? Theme.of(context).colorScheme.primaryContainer
                        : Colors.grey.shade200,
                    child: Icon(
                      Icons.groups,
                      color: isActive
                          ? Theme.of(context).colorScheme.primary
                          : Colors.grey,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              tontine['name'] as String,
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            if (isAdmin) ...[
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: Theme.of(context).colorScheme.primary,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: const Text(
                                  'Admin',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 10,
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${tontine['members']} membres • ${tontine['frequency']}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  _buildStatusChip(context, tontine['status'] as String),
                ],
              ),
              const SizedBox(height: 16),
              const Divider(height: 1),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _buildInfoItem(
                    context,
                    icon: Icons.attach_money,
                    label: 'Cotisation',
                    value: '\$${tontine['amount']}',
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.people,
                    label: 'Membres',
                    value: '${tontine['members']}',
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.calendar_today,
                    label: 'Fréquence',
                    value: (tontine['frequency'] as String).substring(0, 4),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStatusChip(BuildContext context, String status) {
    Color color;
    String label;

    switch (status) {
      case 'ACTIVE':
        color = Colors.green;
        label = 'Active';
        break;
      case 'PENDING':
        color = Colors.orange;
        label = 'En attente';
        break;
      case 'COMPLETED':
        color = Colors.blue;
        label = 'Terminée';
        break;
      default:
        color = Colors.grey;
        label = status;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withOpacity(0.5)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 12,
          fontWeight: FontWeight.w500,
        ),
      ),
    );
  }

  Widget _buildInfoItem(
    BuildContext context, {
    required IconData icon,
    required String label,
    required String value,
  }) {
    return Column(
      children: [
        Icon(icon, size: 20, color: Colors.grey),
        const SizedBox(height: 4),
        Text(
          value,
          style: Theme.of(context).textTheme.titleSmall?.copyWith(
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
}
