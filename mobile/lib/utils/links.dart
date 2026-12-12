import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/api_service.dart';

/// Pages du site public, servies par l'API depuis backend/public.
class SiteLinks {
  static const String home = ApiConfig.baseUrl;
  static const String pilot = '$home/#pilote';
  static const String faq = '$home/legal/faq.html';
  static const String guide = '$home/legal/guide.html';
  static const String cgu = '$home/legal/cgu.html';
  static const String privacy = '$home/legal/confidentialite.html';
  static const String accountDeletion = '$home/legal/suppression-compte.html';

  static const String supportEmail = 'likelemba.rdc@gmail.com';
  static const String supportPhone = '+33749199894';
  static const String supportPhoneLabel = '+33 7 49 19 98 94';
}

/// Ouvre un lien (site, e-mail, téléphone) hors de l'app. Prévient
/// l'utilisateur au lieu de lever une erreur si rien ne peut l'ouvrir.
Future<void> openLink(BuildContext context, String url) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  var opened = false;
  try {
    opened = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {
    opened = false;
  }
  if (!opened) {
    messenger?.showSnackBar(
      SnackBar(content: Text('Impossible d’ouvrir $url')),
    );
  }
}
