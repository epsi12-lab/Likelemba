/// Briques d'interface communes (lot 3h) : pastilles de statut, anneau de
/// progression, en-têtes de section, états vides, squelettes de chargement.
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../utils/declarations.dart';
import '../utils/theme.dart';

/// Retours tactiles discrets sur les actions importantes.
class Haptics {
  static Future<void> success() => HapticFeedback.mediumImpact();
  static Future<void> tap() => HapticFeedback.selectionClick();
  static Future<void> warning() => HapticFeedback.heavyImpact();
}

/// Fond doux associé à une teinte de statut.
Color statusToneBackground(BuildContext context, StatusTone tone) {
  final c = context.appColors;
  final scheme = Theme.of(context).colorScheme;
  return switch (tone) {
    StatusTone.info => c.infoContainer,
    StatusTone.warning => c.warningContainer,
    StatusTone.success => c.successContainer,
    StatusTone.danger => scheme.errorContainer,
    StatusTone.disputed => c.disputed.withAlpha(40),
    StatusTone.neutral => scheme.surfaceContainerHighest,
  };
}

/// Pastille « Validé », « À valider »… Change de teinte en douceur.
class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.label, required this.tone, this.icon});

  final String label;
  final StatusTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final fg = tone == StatusTone.danger
        ? Theme.of(context).colorScheme.onErrorContainer
        : statusToneColor(context, tone);
    return AnimatedContainer(
      duration: const Duration(milliseconds: 250),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: statusToneBackground(context, tone),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

/// Anneau de progression animé, avec un libellé au centre.
class ProgressRing extends StatelessWidget {
  const ProgressRing({super.key, required this.value, this.size = 64, this.stroke = 7, this.center, this.color});

  final double value;
  final double size;
  final double stroke;
  final Widget? center;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SizedBox(
      width: size,
      height: size,
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: value.clamp(0, 1)),
        duration: const Duration(milliseconds: 700),
        curve: Curves.easeOutCubic,
        builder: (context, v, _) => Stack(
          alignment: Alignment.center,
          children: [
            SizedBox.expand(
              child: CircularProgressIndicator(
                value: v,
                strokeWidth: stroke,
                strokeCap: StrokeCap.round,
                backgroundColor: scheme.surfaceContainerHighest,
                valueColor: AlwaysStoppedAnimation(color ?? scheme.primary),
              ),
            ),
            if (center != null) center!,
          ],
        ),
      ),
    );
  }
}

/// Titre de section avec une action facultative à droite.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.trailing, this.padding = const EdgeInsets.fromLTRB(4, 20, 4, 8)});

  final String title;
  final Widget? trailing;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: padding,
      child: Row(
        children: [
          Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

/// État vide : une invitation à agir plutôt qu'un simple « rien ici ».
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, required this.message, this.action});

  final IconData icon;
  final String title;
  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: BoxDecoration(color: scheme.surfaceContainerHighest, borderRadius: BorderRadius.circular(24)),
            child: Icon(icon, size: 34, color: scheme.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          Text(title, style: text.titleMedium, textAlign: TextAlign.center),
          const SizedBox(height: 6),
          Text(message, style: text.bodyMedium?.copyWith(color: scheme.onSurfaceVariant), textAlign: TextAlign.center),
          if (action != null) ...[
            const SizedBox(height: 20),
            action!,
          ],
        ],
      ),
    );
  }
}

/// Message d'erreur avec un bouton pour réessayer.
class ErrorState extends StatelessWidget {
  const ErrorState({super.key, required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return EmptyState(
      icon: Icons.wifi_off_rounded,
      title: 'Impossible de charger',
      message: message,
      action: OutlinedButton.icon(
        onPressed: onRetry,
        icon: const Icon(Icons.refresh),
        label: const Text('Réessayer'),
      ),
    );
  }
}

/// Zone grise qui pulse doucement pendant un chargement.
class SkeletonBox extends StatefulWidget {
  const SkeletonBox({super.key, this.width, this.height = 14, this.radius = 8});

  final double? width;
  final double height;
  final double radius;

  @override
  State<SkeletonBox> createState() => _SkeletonBoxState();
}

class _SkeletonBoxState extends State<SkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).colorScheme.surfaceContainerHighest;
    return FadeTransition(
      opacity: Tween<double>(begin: 0.45, end: 1).animate(_controller),
      child: Container(
        width: widget.width,
        height: widget.height,
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(widget.radius)),
      ),
    );
  }
}

/// Liste de cartes fantômes, à la forme des vraies, pendant le chargement.
class SkeletonList extends StatelessWidget {
  const SkeletonList({super.key, this.count = 3, this.padding = EdgeInsets.zero, this.shrinkWrap = false});

  final int count;
  final EdgeInsets padding;
  final bool shrinkWrap;

  @override
  Widget build(BuildContext context) {
    final cards = [
      for (var i = 0; i < count; i++)
        const Card(
          child: Padding(
            padding: EdgeInsets.all(16),
            child: Row(
              children: [
                SkeletonBox(width: 40, height: 40, radius: 20),
                SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SkeletonBox(width: 140, height: 14),
                      SizedBox(height: 8),
                      SkeletonBox(width: 90, height: 12),
                    ],
                  ),
                ),
                SkeletonBox(width: 64, height: 22, radius: 11),
              ],
            ),
          ),
        ),
    ];
    return Semantics(
      label: 'Chargement',
      child: shrinkWrap
          ? Padding(padding: padding, child: Column(children: cards))
          : ListView(padding: padding, physics: const NeverScrollableScrollPhysics(), children: cards),
    );
  }
}
