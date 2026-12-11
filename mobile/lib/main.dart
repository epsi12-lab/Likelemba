import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app.dart';
import 'services/push_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Sans configuration Firebase, l'app démarre sans notifications push.
  await PushService.initialize();
  
  runApp(
    const ProviderScope(
      child: LikelembaApp(),
    ),
  );
}
