import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../providers/user_provider.dart';
import '../utils/router.dart';
import 'api_service.dart';

/// Messages affichés quand une notification arrive app ouverte.
final rootScaffoldMessengerKey = GlobalKey<ScaffoldMessengerState>();

/// Identifiants Firebase, passés au build par
/// `--dart-define-from-file=config/firebase.json` (fichier non versionné).
/// Sans eux, l'app fonctionne normalement, sans notifications push.
class PushConfig {
  static const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const senderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const androidApiKey = String.fromEnvironment('FIREBASE_ANDROID_API_KEY');
  static const androidAppId = String.fromEnvironment('FIREBASE_ANDROID_APP_ID');
  static const iosApiKey = String.fromEnvironment('FIREBASE_IOS_API_KEY');
  static const iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');
  static const iosBundleId = 'com.likelemba.app';

  /// Plateforme courante prise en charge et configurée, sinon null.
  static FirebaseOptions? options() {
    if (kIsWeb || projectId.isEmpty || senderId.isEmpty) return null;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        if (androidApiKey.isEmpty || androidAppId.isEmpty) return null;
        return const FirebaseOptions(
          apiKey: androidApiKey,
          appId: androidAppId,
          messagingSenderId: senderId,
          projectId: projectId,
        );
      case TargetPlatform.iOS:
        if (iosApiKey.isEmpty || iosAppId.isEmpty) return null;
        return const FirebaseOptions(
          apiKey: iosApiKey,
          appId: iosAppId,
          messagingSenderId: senderId,
          projectId: projectId,
          iosBundleId: iosBundleId,
        );
      default:
        return null;
    }
  }
}

/// Notifications push : jeton de l'appareil, réception, ouverture.
class PushService {
  PushService(this._ref);

  final Ref _ref;
  bool _firebaseReady = false;
  bool _started = false;
  /// Dernier jeton reçu de Firebase, à retirer de l'API à la déconnexion.
  String? _token;
  final List<StreamSubscription<dynamic>> _subscriptions = [];

  /// À appeler une fois au démarrage, avant runApp. Ne fait jamais planter l'app.
  static Future<bool> initialize() async {
    final options = PushConfig.options();
    if (options == null) return false;
    try {
      await Firebase.initializeApp(options: options);
      return true;
    } catch (e) {
      debugPrint('Push désactivé : initialisation Firebase impossible ($e)');
      return false;
    }
  }

  bool get available => Firebase.apps.isNotEmpty;

  /// Après connexion : autorisation, jeton envoyé à l'API, écoute des messages.
  Future<void> start() async {
    if (_started || !available) return;
    _started = true;
    _firebaseReady = true;
    final messaging = FirebaseMessaging.instance;
    try {
      final settings = await messaging.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;

      // Firebase annonce le jeton à l'inscription puis à chaque renouvellement.
      _subscriptions.add(messaging.onRegistered.listen(_register));
      await messaging.register();

      // App ouverte : le système n'affiche rien, on prévient dans l'app.
      _subscriptions.add(FirebaseMessaging.onMessage.listen(_onForeground));
      // Notification touchée, app en arrière-plan.
      _subscriptions.add(FirebaseMessaging.onMessageOpenedApp.listen(_open));
      // Notification touchée, app fermée.
      final initial = await messaging.getInitialMessage();
      if (initial != null) _open(initial);
    } catch (e) {
      debugPrint('Push : démarrage incomplet ($e)');
    }
  }

  /// Avant la déconnexion : l'appareil cesse de recevoir pour ce compte.
  Future<void> stop() async {
    for (final s in _subscriptions) {
      await s.cancel();
    }
    _subscriptions.clear();
    _started = false;
    if (!_firebaseReady) return;
    // Deux étapes indépendantes : après une suppression de compte, l'API
    // refuse la première (session révoquée) mais l'appareil doit quand même
    // cesser de recevoir les notifications.
    final token = _token;
    _token = null;
    if (token != null) {
      try {
        await _ref.read(apiServiceProvider).unregisterDevice(token);
      } catch (e) {
        debugPrint('Push : appareil non désinscrit côté serveur ($e)');
      }
    }
    try {
      await FirebaseMessaging.instance.unregister();
    } catch (e) {
      debugPrint('Push : désinscription Firebase incomplète ($e)');
    }
  }

  Future<void> _register(String token) async {
    _token = token;
    final platform = defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';
    try {
      await _ref.read(apiServiceProvider).registerDevice(token, platform);
    } catch (e) {
      debugPrint('Push : jeton non enregistré ($e)');
    }
  }

  void _onForeground(RemoteMessage message) {
    _ref.invalidate(unreadNotificationsProvider);
    _ref.invalidate(notificationsProvider);
    final title = message.notification?.title;
    if (title == null) return;
    rootScaffoldMessengerKey.currentState?.showSnackBar(
      SnackBar(
        content: Text(title),
        // Un bandeau avec bouton ne disparaît plus seul depuis Flutter 3.35 :
        // la notification reste de toute façon dans le centre.
        persist: false,
        duration: const Duration(seconds: 5),
        action: message.data['tontine_id'] == null
            ? null
            : SnackBarAction(label: 'Voir', onPressed: () => _open(message)),
      ),
    );
  }

  void _open(RemoteMessage message) {
    _ref.invalidate(unreadNotificationsProvider);
    final tontineId = message.data['tontine_id'];
    if (tontineId is String && tontineId.isNotEmpty) {
      _ref.read(routerProvider).goNamed('tontine-detail', pathParameters: {'id': tontineId});
    }
  }
}

final pushServiceProvider = Provider<PushService>((ref) => PushService(ref));

/// Démarre le push une fois l'utilisateur connecté (écran d'accueil).
class PushGate extends ConsumerStatefulWidget {
  const PushGate({super.key, required this.child});
  final Widget child;

  @override
  ConsumerState<PushGate> createState() => _PushGateState();
}

class _PushGateState extends ConsumerState<PushGate> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.read(pushServiceProvider).start();
    });
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
