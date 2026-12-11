import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../providers/user_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/dates.dart';
import '../../widgets/ui.dart';
import '../../utils/notifications.dart';

/// Cloche de la barre du haut, avec le nombre de notifications non lues.
class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final badge = unreadBadge(ref.watch(unreadNotificationsProvider).value ?? 0);
    return IconButton(
      tooltip: badge == null ? 'Notifications' : 'Notifications, $badge non lue(s)',
      icon: Badge(
        isLabelVisible: badge != null,
        label: Text(badge ?? ''),
        child: const Icon(Icons.notifications_outlined),
      ),
      onPressed: () async {
        await Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen()));
        if (context.mounted) ref.invalidate(unreadNotificationsProvider);
      },
    );
  }
}

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  Future<void> _open(BuildContext context, WidgetRef ref, Map<String, dynamic> n) async {
    if (n['read'] != true) {
      // Une erreur de marquage ne doit pas empêcher d'ouvrir la tontine.
      try {
        await ref.read(apiServiceProvider).markNotificationRead(n['id'] as String);
      } catch (_) {
        // Sans effet sur la suite : la notification restera simplement non lue.
      }
      if (!context.mounted) return;
      ref.invalidate(notificationsProvider);
      ref.invalidate(unreadNotificationsProvider);
    }
    final tontineId = n['tontine_id'] as String?;
    if (tontineId == null || !context.mounted) return;
    final router = GoRouter.of(context);
    Navigator.pop(context);
    router.goNamed('tontine-detail', pathParameters: {'id': tontineId});
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(notificationsProvider);
    final unread = (async.value?['unread'] as num?)?.toInt() ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          if (unread > 0)
            TextButton(
              onPressed: () async {
                try {
                  await ref.read(apiServiceProvider).markAllNotificationsRead();
                } catch (e) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(apiErrorMessage(e, fallback: 'Action impossible.'))),
                    );
                  }
                }
                ref.invalidate(notificationsProvider);
                ref.invalidate(unreadNotificationsProvider);
              },
              style: TextButton.styleFrom(foregroundColor: Theme.of(context).appBarTheme.foregroundColor),
              child: const Text('Tout marquer comme lu'),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(notificationsProvider);
          ref.invalidate(unreadNotificationsProvider);
        },
        child: async.when(
          data: (result) {
            final items = (result['items'] as List? ?? const []).cast<Map>().map(Map<String, dynamic>.from).toList();
            if (items.isEmpty) {
              return ListView(children: const [
                SizedBox(height: 40),
                EmptyState(
                  icon: Icons.notifications_none,
                  title: 'Aucune notification',
                  message: 'Rappels d’échéance, validations et messages de vos tontines arriveront ici.',
                ),
              ]);
            }
            return ListView.separated(
              itemCount: items.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (context, index) => _NotificationTile(
                notification: items[index],
                onTap: () => _open(context, ref, items[index]),
              ),
            );
          },
          loading: () => const SkeletonList(count: 5),
          error: (e, _) => ListView(children: [
            ErrorState(
              message: apiErrorMessage(e, fallback: 'Notifications indisponibles.'),
              onRetry: () => ref.invalidate(notificationsProvider),
            ),
          ]),
        ),
      ),
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.notification, required this.onTap});
  final Map<String, dynamic> notification;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final unread = notification['read'] != true;
    final createdAt = parseApiDate(notification['created_at']);
    return ListTile(
      onTap: onTap,
      tileColor: unread ? scheme.primaryContainer.withAlpha(60) : null,
      leading: CircleAvatar(
        backgroundColor: unread ? scheme.primaryContainer : scheme.surfaceContainerHighest,
        child: Icon(
          notificationIcon(notification['type'] as String?),
          color: unread ? scheme.onPrimaryContainer : scheme.onSurfaceVariant,
        ),
      ),
      title: Text(
        notification['title'] as String? ?? '',
        style: TextStyle(fontWeight: unread ? FontWeight.bold : FontWeight.normal),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(notification['body'] as String? ?? ''),
          if (createdAt != null) ...[
            const SizedBox(height: 4),
            Text(formatRelative(createdAt), style: Theme.of(context).textTheme.bodySmall),
          ],
        ],
      ),
      isThreeLine: true,
      trailing: unread
          ? Icon(Icons.circle, size: 10, color: scheme.primary, semanticLabel: 'Non lue')
          : null,
    );
  }
}

/// Préférences d'envoi sur le téléphone ; le centre de notifications reste complet.
class NotificationSettingsDialog extends ConsumerWidget {
  const NotificationSettingsDialog({super.key});

  Future<void> _update(BuildContext context, WidgetRef ref, {bool? reminders, bool? activity}) async {
    try {
      await ref.read(apiServiceProvider).updateNotificationSettings(pushReminders: reminders, pushActivity: activity);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e, fallback: 'Réglage non enregistré.'))),
        );
      }
    }
    ref.invalidate(notificationSettingsProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(notificationSettingsProvider);
    return AlertDialog(
      title: const Text('Notifications sur le téléphone'),
      content: settings.when(
        data: (s) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Rappels de versement'),
              subtitle: const Text('3 jours avant, la veille, le jour J et en cas de retard'),
              value: s['push_reminders'] == true,
              onChanged: (v) => _update(context, ref, reminders: v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Activité de mes tontines'),
              subtitle: const Text('Versements à valider, décisions, messages, échanges de tours'),
              value: s['push_activity'] == true,
              onChanged: (v) => _update(context, ref, activity: v),
            ),
            const SizedBox(height: 8),
            Text(
              'Toutes les notifications restent visibles dans l’app, quels que soient ces réglages.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        loading: () => const SizedBox(height: 120, child: Center(child: CircularProgressIndicator())),
        error: (e, _) => Text(apiErrorMessage(e, fallback: 'Réglages indisponibles.')),
      ),
      actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Fermer'))],
    );
  }
}
