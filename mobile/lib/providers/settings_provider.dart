import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Préférences locales du téléphone, chargées une fois au démarrage (main).
final sharedPreferencesProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('sharedPreferencesProvider doit être fourni dans main()'),
);

const _themeModeKey = 'theme_mode';
const _onboardingKey = 'onboarding_done';

/// Apparence choisie : celle du téléphone par défaut, ou clair, ou sombre.
class ThemeModeNotifier extends Notifier<ThemeMode> {
  @override
  ThemeMode build() {
    final saved = ref.read(sharedPreferencesProvider).getString(_themeModeKey);
    return ThemeMode.values.firstWhere((m) => m.name == saved, orElse: () => ThemeMode.system);
  }

  Future<void> set(ThemeMode mode) async {
    state = mode;
    await ref.read(sharedPreferencesProvider).setString(_themeModeKey, mode.name);
  }
}

final themeModeProvider = NotifierProvider<ThemeModeNotifier, ThemeMode>(ThemeModeNotifier.new);

String themeModeLabel(ThemeMode mode) => switch (mode) {
      ThemeMode.system => 'Comme le téléphone',
      ThemeMode.light => 'Clair',
      ThemeMode.dark => 'Sombre',
    };

/// Vrai une fois les écrans de présentation vus (ou passés).
bool onboardingDone(SharedPreferences prefs) => prefs.getBool(_onboardingKey) ?? false;

Future<void> markOnboardingDone(SharedPreferences prefs) => prefs.setBool(_onboardingKey, true);
