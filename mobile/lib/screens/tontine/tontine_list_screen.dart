import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/tontine_provider.dart';
import '../../utils/currency.dart';
import '../../utils/tontine_settings.dart';
import '../../utils/theme.dart';

class TontineListScreen extends ConsumerStatefulWidget {
  const TontineListScreen({super.key});

  @override
  ConsumerState<TontineListScreen> createState() => _TontineListScreenState();
}

class _TontineListScreenState extends ConsumerState<TontineListScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  final TextEditingController _searchController = TextEditingController();
  bool _showSearch = false;
  String _search = '';
  int? _year;

  static const List<String> _ongoingStatuses = ['PENDING', 'ACTIVE'];
  static const List<String> _completedStatuses = ['COMPLETED'];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: _showSearch
            ? TextField(
                controller: _searchController,
                autofocus: true,
                decoration: const InputDecoration(
                  hintText: 'Rechercher une tontine…',
                  border: InputBorder.none,
                ),
                onChanged: (value) => setState(() => _search = value),
              )
            : const Text('Mes Tontines'),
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
            icon: const Icon(Icons.filter_alt_outlined),
            tooltip: 'Filtrer par année',
            onSelected: (value) => setState(() => _year = value),
            itemBuilder: (context) {
              final currentYear = DateTime.now().year;
              return [
                const PopupMenuItem(value: null, child: Text('Toutes les années')),
                for (int y = currentYear; y >= currentYear - 4; y--)
                  PopupMenuItem(value: y, child: Text('$y')),
              ];
            },
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          // Couleurs des onglets : thème (tabBarTheme), lisibles sur l'en-tête.
          tabs: const [
            Tab(text: 'En cours'),
            Tab(text: 'Terminées'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _TontineListTab(
            filter: TontineListFilter(status: _ongoingStatuses, search: _search, year: _year),
          ),
          _TontineListTab(
            filter: TontineListFilter(status: _completedStatuses, search: _search, year: _year),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.goNamed('create-tontine'),
        icon: const Icon(Icons.add),
        label: const Text('Créer'),
      ),
    );
  }
}

class _TontineListTab extends ConsumerWidget {
  final TontineListFilter filter;
  const _TontineListTab({required this.filter});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final resultAsync = ref.watch(tontineListProvider(filter));

    return resultAsync.when(
      data: (result) {
        final tontines = (result['data'] as List).cast<Map<String, dynamic>>();
        if (tontines.isEmpty) {
          return Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.groups_outlined, size: 64, color: Theme.of(context).colorScheme.onSurfaceVariant),
                const SizedBox(height: 16),
                Text(
                  filter.status.contains('COMPLETED')
                      ? 'Aucune tontine terminée'
                      : 'Aucune tontine en cours',
                ),
              ],
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async => ref.refresh(tontineListProvider(filter)),
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: tontines.length,
            itemBuilder: (context, index) => _buildTontineCard(context, tontines[index]),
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
              onPressed: () => ref.refresh(tontineListProvider(filter)),
              child: const Text('Réessayer'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTontineCard(BuildContext context, Map<String, dynamic> tontine) {
    final status = tontine['status'] as String;
    final isActive = status == 'ACTIVE';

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
                        : Theme.of(context).colorScheme.surfaceContainerHighest,
                    child: Icon(
                      Icons.groups,
                      color: isActive
                          ? Theme.of(context).colorScheme.primary
                          : Theme.of(context).colorScheme.onSurfaceVariant,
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
                          frequencyLabel(tontine['frequency'] as String?),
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
                    icon: Icons.payments_outlined,
                    label: 'Cotisation',
                    value: formatMoney(tontine['amount_per_member'], tontine['currency'] as String?),
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.calendar_today,
                    label: 'Fréquence',
                    value: frequencyLabel(tontine['frequency'] as String?),
                  ),
                  _buildInfoItem(
                    context,
                    icon: Icons.settings_suggest,
                    label: 'Ordre',
                    value: selectionMethodLabel(tontine['selection_method'] as String?),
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

    final colors = context.appColors;
    switch (status) {
      case 'ACTIVE':
        color = colors.success;
        label = 'Active';
        break;
      case 'PENDING':
        color = colors.warning;
        label = 'En attente';
        break;
      case 'COMPLETED':
        color = colors.info;
        label = 'Terminée';
        break;
      default:
        color = colors.neutral;
        label = status;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: color.withAlpha(26),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withAlpha(128)),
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
        Icon(icon, size: 20, color: Theme.of(context).colorScheme.onSurfaceVariant),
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
