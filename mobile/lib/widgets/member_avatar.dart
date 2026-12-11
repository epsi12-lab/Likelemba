import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../providers/tontine_provider.dart';

/// Initiales affichées quand un membre n'a pas de photo.
String initialsOf(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.characters.take(2).toString().toUpperCase();
  return (parts.first.characters.first + parts.last.characters.first).toUpperCase();
}

/// Photo de profil d'un membre, ou ses initiales. La photo passe par l'API,
/// qui ne la montre qu'aux membres des mêmes tontines.
class MemberAvatar extends ConsumerWidget {
  const MemberAvatar({
    super.key,
    required this.userId,
    required this.name,
    this.avatarKey,
    this.radius = 20,
    this.backgroundColor,
    this.foregroundColor,
  });

  final String? userId;
  final String name;
  final String? avatarKey;
  final double radius;
  final Color? backgroundColor;
  final Color? foregroundColor;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scheme = Theme.of(context).colorScheme;
    final bytes = (userId != null && avatarKey != null)
        ? ref.watch(avatarProvider((userId: userId!, avatarKey: avatarKey!))).value
        : null;
    return CircleAvatar(
      radius: radius,
      backgroundColor: backgroundColor ?? scheme.primaryContainer,
      backgroundImage: bytes != null ? MemoryImage(bytes) : null,
      child: bytes == null
          ? Text(
              initialsOf(name),
              semanticsLabel: name,
              style: TextStyle(
                fontSize: radius * 0.7,
                fontWeight: FontWeight.bold,
                color: foregroundColor ?? scheme.onPrimaryContainer,
              ),
            )
          : null,
    );
  }
}
