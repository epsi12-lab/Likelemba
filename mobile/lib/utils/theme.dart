import 'package:flutter/material.dart';

/// Couleurs de la marque Likelemba (palette validée en 3g) : en-tête gris
/// ardoise, actions en vert profond, accents or. Ne pas les utiliser
/// directement dans les écrans : passer par `Theme.of(context).colorScheme`
/// ou `context.appColors`, qui s'adaptent au mode clair ou sombre.
class Brand {
  static const green = Color(0xFF1F5C3F);
  static const greenLight = Color(0xFF7FB89A);
  static const gold = Color(0xFFC9A227);
  static const goldLight = Color(0xFFD9B84A);
  static const slate = Color(0xFF4A524E);
  static const ink = Color(0xFF1F2420);
  static const paper = Color(0xFFF5F5F2);
}

/// Couleurs de sens (statuts, rôles), en version claire et sombre.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.success,
    required this.successContainer,
    required this.warning,
    required this.warningContainer,
    required this.info,
    required this.infoContainer,
    required this.disputed,
    required this.neutral,
    required this.gold,
    required this.goldContainer,
    required this.onGoldContainer,
    required this.header,
    required this.onHeader,
  });

  /// Validé, à l'heure.
  final Color success;
  final Color successContainer;

  /// Précision demandée, retard léger.
  final Color warning;
  final Color warningContainer;

  /// Déclaré, en attente de validation.
  final Color info;
  final Color infoContainer;

  /// Contesté par le bénéficiaire.
  final Color disputed;

  /// Pas encore déclaré, textes et icônes discrets.
  final Color neutral;

  /// Or de la marque : bénéficiaire du tour, administrateur, mises en avant.
  final Color gold;
  final Color goldContainer;
  final Color onGoldContainer;

  /// En-têtes (barre d'application, bandeaux) : gris ardoise.
  final Color header;
  final Color onHeader;

  static const light = AppColors(
    success: Color(0xFF2E7D4F),
    successContainer: Color(0xFFD9EDDF),
    warning: Color(0xFFA85F00),
    warningContainer: Color(0xFFFCE7C8),
    info: Color(0xFF2F5E8C),
    infoContainer: Color(0xFFDCE8F5),
    disputed: Color(0xFF7B3FA0),
    neutral: Color(0xFF6B726E),
    gold: Brand.gold,
    goldContainer: Color(0xFFF6EBC4),
    onGoldContainer: Color(0xFF5C4609),
    header: Brand.slate,
    onHeader: Colors.white,
  );

  static const dark = AppColors(
    success: Color(0xFF85CDA0),
    successContainer: Color(0xFF1E3A2A),
    warning: Color(0xFFF0B85A),
    warningContainer: Color(0xFF4A3410),
    info: Color(0xFF9CC2EA),
    infoContainer: Color(0xFF1C3148),
    disputed: Color(0xFFD1A6F0),
    neutral: Color(0xFFA9AFAB),
    gold: Brand.goldLight,
    goldContainer: Color(0xFF4A3C0B),
    onGoldContainer: Color(0xFFF6EBC4),
    header: Color(0xFF2A2F2C),
    onHeader: Color(0xFFE6E8E4),
  );

  @override
  AppColors copyWith({
    Color? success,
    Color? successContainer,
    Color? warning,
    Color? warningContainer,
    Color? info,
    Color? infoContainer,
    Color? disputed,
    Color? neutral,
    Color? gold,
    Color? goldContainer,
    Color? onGoldContainer,
    Color? header,
    Color? onHeader,
  }) =>
      AppColors(
        success: success ?? this.success,
        successContainer: successContainer ?? this.successContainer,
        warning: warning ?? this.warning,
        warningContainer: warningContainer ?? this.warningContainer,
        info: info ?? this.info,
        infoContainer: infoContainer ?? this.infoContainer,
        disputed: disputed ?? this.disputed,
        neutral: neutral ?? this.neutral,
        gold: gold ?? this.gold,
        goldContainer: goldContainer ?? this.goldContainer,
        onGoldContainer: onGoldContainer ?? this.onGoldContainer,
        header: header ?? this.header,
        onHeader: onHeader ?? this.onHeader,
      );

  @override
  AppColors lerp(ThemeExtension<AppColors>? other, double t) {
    if (other is! AppColors) return this;
    Color l(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppColors(
      success: l(success, other.success),
      successContainer: l(successContainer, other.successContainer),
      warning: l(warning, other.warning),
      warningContainer: l(warningContainer, other.warningContainer),
      info: l(info, other.info),
      infoContainer: l(infoContainer, other.infoContainer),
      disputed: l(disputed, other.disputed),
      neutral: l(neutral, other.neutral),
      gold: l(gold, other.gold),
      goldContainer: l(goldContainer, other.goldContainer),
      onGoldContainer: l(onGoldContainer, other.onGoldContainer),
      header: l(header, other.header),
      onHeader: l(onHeader, other.onHeader),
    );
  }
}

extension AppColorsContext on BuildContext {
  AppColors get appColors => Theme.of(this).extension<AppColors>() ?? AppColors.light;
}

class AppTheme {
  static const fontFamily = 'PlusJakartaSans';

  static const _lightScheme = ColorScheme(
    brightness: Brightness.light,
    primary: Brand.green,
    onPrimary: Colors.white,
    primaryContainer: Color(0xFFD6E8DD),
    onPrimaryContainer: Color(0xFF0E2E1F),
    secondary: Brand.gold,
    onSecondary: Color(0xFF2B2200),
    secondaryContainer: Color(0xFFF6EBC4),
    onSecondaryContainer: Color(0xFF5C4609),
    tertiary: Brand.slate,
    onTertiary: Colors.white,
    tertiaryContainer: Color(0xFFE6E8E4),
    onTertiaryContainer: Brand.ink,
    error: Color(0xFFB3261E),
    onError: Colors.white,
    errorContainer: Color(0xFFF9DEDC),
    onErrorContainer: Color(0xFF410E0B),
    surface: Colors.white,
    onSurface: Brand.ink,
    onSurfaceVariant: Color(0xFF5B625E),
    surfaceContainerLowest: Colors.white,
    surfaceContainerLow: Color(0xFFFAFAF8),
    surfaceContainer: Color(0xFFF2F3F0),
    surfaceContainerHigh: Color(0xFFECEDEA),
    surfaceContainerHighest: Color(0xFFE6E8E4),
    outline: Color(0xFFB8BCB8),
    outlineVariant: Color(0xFFE2E4E0),
    inverseSurface: Color(0xFF2F3431),
    onInverseSurface: Color(0xFFEFF1ED),
    inversePrimary: Brand.greenLight,
    shadow: Colors.black,
    scrim: Colors.black,
  );

  static const _darkScheme = ColorScheme(
    brightness: Brightness.dark,
    primary: Brand.greenLight,
    onPrimary: Color(0xFF0B2A1B),
    primaryContainer: Brand.green,
    onPrimaryContainer: Color(0xFFD6E8DD),
    secondary: Brand.goldLight,
    onSecondary: Color(0xFF2B2200),
    secondaryContainer: Color(0xFF4A3C0B),
    onSecondaryContainer: Color(0xFFF6EBC4),
    tertiary: Color(0xFFB5BAB6),
    onTertiary: Color(0xFF1F2420),
    tertiaryContainer: Color(0xFF3A403D),
    onTertiaryContainer: Color(0xFFE6E8E4),
    error: Color(0xFFF2B8B5),
    onError: Color(0xFF601410),
    errorContainer: Color(0xFF8C1D18),
    onErrorContainer: Color(0xFFF9DEDC),
    surface: Color(0xFF1A1D1B),
    onSurface: Color(0xFFE6E8E4),
    onSurfaceVariant: Color(0xFFB5BAB6),
    surfaceContainerLowest: Color(0xFF121413),
    surfaceContainerLow: Color(0xFF1D201E),
    surfaceContainer: Color(0xFF222623),
    surfaceContainerHigh: Color(0xFF2A2E2B),
    surfaceContainerHighest: Color(0xFF333834),
    outline: Color(0xFF6F7672),
    outlineVariant: Color(0xFF3A403D),
    inverseSurface: Color(0xFFE6E8E4),
    onInverseSurface: Color(0xFF2F3431),
    inversePrimary: Brand.green,
    shadow: Colors.black,
    scrim: Colors.black,
  );

  static ThemeData get lightTheme => _build(_lightScheme, AppColors.light, Brand.paper);

  static ThemeData get darkTheme => _build(_darkScheme, AppColors.dark, const Color(0xFF121413));

  static ThemeData _build(ColorScheme scheme, AppColors colors, Color background) {
    final base = ThemeData(useMaterial3: true, colorScheme: scheme, fontFamily: fontFamily);
    final text = base.textTheme.copyWith(
      displaySmall: base.textTheme.displaySmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.5),
      headlineLarge: base.textTheme.headlineLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.5),
      headlineMedium: base.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.3),
      headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
      titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w600),
      titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
      titleSmall: base.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
      labelLarge: base.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w600),
    );
    final rounded = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
    const buttonPadding = EdgeInsets.symmetric(horizontal: 24, vertical: 14);
    const buttonSize = Size(64, 50);

    return base.copyWith(
      scaffoldBackgroundColor: background,
      textTheme: text,
      extensions: [colors],
      appBarTheme: AppBarTheme(
        backgroundColor: colors.header,
        foregroundColor: colors.onHeader,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleTextStyle: text.titleLarge?.copyWith(color: colors.onHeader, fontSize: 19),
      ),
      cardTheme: CardThemeData(
        color: scheme.surface,
        elevation: 0,
        margin: const EdgeInsets.symmetric(vertical: 6),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: scheme.outlineVariant),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          elevation: 0,
          minimumSize: buttonSize,
          padding: buttonPadding,
          shape: rounded,
          textStyle: text.labelLarge?.copyWith(fontSize: 15),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: buttonSize,
          padding: buttonPadding,
          shape: rounded,
          textStyle: text.labelLarge?.copyWith(fontSize: 15),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: scheme.primary,
          side: BorderSide(color: scheme.outline),
          minimumSize: buttonSize,
          padding: buttonPadding,
          shape: rounded,
          textStyle: text.labelLarge?.copyWith(fontSize: 15),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: scheme.primary,
          textStyle: text.labelLarge,
          shape: rounded,
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: scheme.primary,
        foregroundColor: scheme.onPrimary,
        elevation: 2,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surfaceContainerLow,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.outlineVariant),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.primary, width: 2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.error),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      ),
      chipTheme: base.chipTheme.copyWith(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        side: BorderSide(color: scheme.outlineVariant),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: scheme.surface,
        indicatorColor: scheme.primaryContainer,
        surfaceTintColor: Colors.transparent,
        labelTextStyle: WidgetStatePropertyAll(text.labelMedium?.copyWith(fontWeight: FontWeight.w600)),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: scheme.surface,
        indicatorColor: scheme.primaryContainer,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: colors.onHeader,
        unselectedLabelColor: colors.onHeader.withAlpha(170),
        indicatorColor: colors.gold,
        dividerColor: Colors.transparent,
        labelStyle: text.labelLarge,
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: scheme.surface,
        showDragHandle: true,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: scheme.primary,
        linearTrackColor: scheme.surfaceContainerHighest,
        circularTrackColor: Colors.transparent,
      ),
      dividerTheme: DividerThemeData(color: scheme.outlineVariant, space: 1),
      listTileTheme: ListTileThemeData(iconColor: scheme.onSurfaceVariant),
    );
  }
}
