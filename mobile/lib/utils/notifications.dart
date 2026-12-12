import 'package:flutter/material.dart';

/// Icône d'une notification selon son type (voir l'API, NotificationType).
IconData notificationIcon(String? type) => switch (type) {
      'REMINDER' => Icons.alarm,
      'LATE' => Icons.warning_amber_rounded,
      'DECLARATION_TO_REVIEW' => Icons.fact_check_outlined,
      'DECLARATION_VALIDATED' => Icons.check_circle_outline,
      'DECLARATION_REFUSED' => Icons.cancel_outlined,
      'INFO_REQUESTED' => Icons.help_outline,
      'DECLARATION_DISPUTED' => Icons.report_outlined,
      'NEW_COMMENT' => Icons.chat_bubble_outline,
      'ALL_VALIDATED' || 'RECEIPT_CONFIRMED' => Icons.inventory_2_outlined,
      'TONTINE_STARTED' || 'CYCLE_STARTED' => Icons.play_circle_outline,
      'TONTINE_COMPLETED' => Icons.celebration_outlined,
      'SWAP_REQUESTED' || 'SWAP_TO_APPROVE' || 'SWAP_DECIDED' => Icons.swap_vert,
      'MEMBER_JOINED' || 'JOIN_REQUESTED' || 'JOIN_ACCEPTED' => Icons.person_add_alt,
      'JOIN_DECLINED' => Icons.person_off_outlined,
      'ADMIN_TRANSFERRED' => Icons.admin_panel_settings_outlined,
      'SEASON_INVITED' || 'SEASON_ANSWERED' => Icons.autorenew,
      _ => Icons.notifications_none,
    };

/// Texte de la pastille : rien à 0, « 9+ » au-delà de 9.
String? unreadBadge(int count) => count <= 0 ? null : (count > 9 ? '9+' : '$count');
