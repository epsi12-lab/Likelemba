import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/tontine_provider.dart';
import '../../utils/currency.dart';
import '../../utils/tontine_settings.dart';
import '../../utils/theme.dart';
import '../../utils/my_turn.dart';
import '../../utils/api_error.dart';
import '../../widgets/ui.dart';
import '../../widgets/turn_style.dart';
import '../home/home_screen.dart' show JoinTontineDialog;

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
            : const Text('Mes tontines'),
        actions: [
          IconButton(
            tooltip: _showSearch ? 'Fermer la recherche' : 'Rechercher',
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
          final filtered = filter.search.isNotEmpty || filter.year != null;
          final completed = filter.status.contains('COMPLETED');
          return ListView(
            children: [
              EmptyState(
                icon: filtered ? Icons.search_off : (completed ? Icons.history : Icons.groups_outlined),
                title: filtered
                    ? 'Aucun résultat'
                    : (completed ? 'Aucune tontine terminée' : 'Aucune tontine en cours'),
                message: filtered
                    ? 'Essayez un autre nom ou une autre année.'
                    : (completed
                        ? 'Les tontines arrivées au bout de leur rotation apparaîtront ici, avec leur historique.'
                        : 'Créez une tontine pour vos proches, ou rejoignez-en une avec un code d’invitation.'),
                action: filtered || completed
                    ? null
                    : Wrap(
                        spacing: 10,
                        runSpacing: 8,
                        alignment: WrapAlignment.center,
                        children: [
                          FilledButton.icon(
                            onPressed: () => context.goNamed('create-tontine'),
                            icon: const Icon(Icons.add),
                            label: const Text('Créer'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => showDialog(context: context, builder: (_) => const JoinTontineDialog()),
                            icon: const Icon(Icons.group_add_outlined),
                            label: const Text('Rejoindre'),
                          ),
                        ],
                      ),
              ),
            ],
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
      loading: () => const SkeletonList(count: 3, padding: EdgeInsets.all(16)),
      error: (error, stack) => ErrorState(
        message: apiErrorMessage(error, fallback: 'Vérifiez votre connexion.'),
        onRetry: () => ref.invalidate(tontineListProvider(filter)),
      ),
    );
  }

  Widget _buildTontineCard(BuildContext context, Map<String, dynamic> tontine) {
    final status = tontine['status'] as String;
    final isActive = status == 'ACTIVE';
    final turn = isActive ? MyTurn.fromTontine(tontine) : null;
    final turnInfo = turn == null ? null : turnStyle(turn);

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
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
                  turnInfo != null
                      ? StatusPill(label: turnInfo.label, tone: turnInfo.tone)
                      : _buildStatusChip(context, status),
                ],
              ),
              if (turn != null && turnInfo != null) ...[
                const SizedBox(height: 14),
                Row(
                  children: [
                    ProgressRing(value: turn.progress, size: 26, stroke: 4),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'Tour ${turn.number} · ${turnInfo.sentence}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: Theme.of(context).colorScheme.onSurfaceVariant,
                            ),
                      ),
                    ),
                  ],
                ),
              ],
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
