import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/providers/settings_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<ProviderContainer> _container(Map<String, Object> values) async {
  SharedPreferences.setMockInitialValues(values);
  final prefs = await SharedPreferences.getInstance();
  final container = ProviderContainer(
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('apparence du téléphone par défaut', () async {
    final container = await _container({});
    expect(container.read(themeModeProvider), ThemeMode.system);
  });

  test('le choix est enregistré et relu', () async {
    final container = await _container({});
    await container.read(themeModeProvider.notifier).set(ThemeMode.dark);
    expect(container.read(themeModeProvider), ThemeMode.dark);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('theme_mode'), 'dark');
  });

  test('une valeur inconnue revient au mode du téléphone', () async {
    final container = await _container({'theme_mode': 'violet'});
    expect(container.read(themeModeProvider), ThemeMode.system);
  });

  test('présentation vue une seule fois', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    expect(onboardingDone(prefs), isFalse);
    await markOnboardingDone(prefs);
    expect(onboardingDone(prefs), isTrue);
  });

  test('libellés', () {
    expect(themeModeLabel(ThemeMode.system), 'Comme le téléphone');
    expect(themeModeLabel(ThemeMode.light), 'Clair');
    expect(themeModeLabel(ThemeMode.dark), 'Sombre');
  });
}
