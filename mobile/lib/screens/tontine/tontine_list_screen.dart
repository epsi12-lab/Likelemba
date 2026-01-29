import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/user_provider.dart';

class TontineListScreen extends ConsumerWidget {
  const TontineListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tontinesAsync = ref.watch(userTontinesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Mes Tontines'),
      ),
      body: tontinesAsync.when(
        data: (tontines) => tontines.isEmpty
            ? Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.groups_outlined, size: 64, color: Colors.grey),
                    const SizedBox(height: 16),
                    const Text('Vous n\'avez pas encore de tontine'),
                    const SizedBox(height: 24),
                    ElevatedButton(
                      onPressed: () => context.goNamed('create-tontine'),
                      child: const Text('Créer ma première tontine'),
                    ),
                  ],
                ),
              )
            : ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: tontines.length,
                itemBuilder: (context, index) {
                  final tontine = tontines[index];
                  return _buildTontineCard(context, tontine);
                },
              ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('Erreur: $error'),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => ref.refresh(userTontinesProvider),
                child: const Text('Réessayer'),
              ),
            ],
          ),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.goNamed('create-tontine'),
        icon: const Icon(Icons.add),
        label: const Text('Créer'),
      ),
    );
  }

  Widget _buildTontineCard(BuildContext context, Map<String, dynamic> tontine) {
    final status = tontine['status'] as String;
    final isActive = status == 'ACTIVE';
    // final isAdmin = tontine['isAdmin'] as bool? ?? false; // Le backend doit renvoyer cette info ou on la déduit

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
                        Text(
                          tontine['name'] as String,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          tontine['frequency'] as String,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  _buildStatusChip(context, status),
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
                    icon: tontine['currency'] == 'CDF' ? Icons.money : Icons.attach_money,
                    label: 'Cotisation',
                    value: '${tontine['currency'] == 'CDF' ? '' : '\$'}${tontine['amount_per_member']}${tontine['currency'] == 'CDF' ? ' CDF' : ''}',
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.calendar_today,
                    label: 'Fréquence',
                    value: (tontine['frequency'] as String).substring(0, 4),
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.settings_suggest,
                    label: 'Méthode',
                    value: tontine['selection_method'] as String,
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
