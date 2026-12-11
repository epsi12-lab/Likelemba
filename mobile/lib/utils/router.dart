import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../screens/auth/login_screen.dart';
import '../screens/auth/welcome_screen.dart';
import '../providers/settings_provider.dart';
import '../screens/auth/register_screen.dart';
import '../screens/auth/forgot_pin_screen.dart';
import '../screens/auth/verify_phone_screen.dart';
import '../screens/auth/required_pin_change_screen.dart';
import '../screens/home/home_screen.dart';
import '../screens/tontine/tontine_list_screen.dart';
import '../screens/tontine/tontine_detail_screen.dart';
import '../screens/tontine/create_tontine_screen.dart';
import '../screens/profile/profile_screen.dart';

final routerProvider = Provider<GoRouter>((ref) {
  // Les écrans de présentation ne s'affichent qu'au premier lancement.
  final firstLaunch = !onboardingDone(ref.read(sharedPreferencesProvider));
  return GoRouter(
    initialLocation: firstLaunch ? '/welcome' : '/login',
    debugLogDiagnostics: true,
    routes: [
      GoRoute(
        path: '/welcome',
        name: 'welcome',
        builder: (context, state) => const WelcomeScreen(),
      ),
      // Auth Routes
      GoRoute(
        path: '/login',
        name: 'login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        name: 'register',
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/forgot-pin',
        name: 'forgot-pin',
        builder: (context, state) => const ForgotPinScreen(),
      ),
      GoRoute(
        path: '/reset-pin',
        name: 'reset-pin',
        builder: (context, state) {
          final phoneNumber = state.extra as String? ?? '';
          return ResetPinScreen(phoneNumber: phoneNumber);
        },
      ),
      GoRoute(
        path: '/verify-phone',
        name: 'verify-phone',
        builder: (context, state) {
          final phoneNumber = state.extra as String? ?? '';
          return VerifyPhoneScreen(phoneNumber: phoneNumber);
        },
      ),
      GoRoute(
        path: '/required-pin-change',
        name: 'required-pin-change',
        builder: (context, state) {
          final currentPin = state.extra as String? ?? '';
          return RequiredPinChangeScreen(currentPin: currentPin);
        },
      ),

      // Main App Routes (with bottom navigation)
      ShellRoute(
        builder: (context, state, child) {
          return MainShell(child: child);
        },
        routes: [
          GoRoute(
            path: '/home',
            name: 'home',
            builder: (context, state) => const HomeScreen(),
          ),
          GoRoute(
            path: '/tontines',
            name: 'tontines',
            builder: (context, state) => const TontineListScreen(),
            routes: [
              GoRoute(
                path: 'create',
                name: 'create-tontine',
                builder: (context, state) => const CreateTontineScreen(),
              ),
              GoRoute(
                path: ':id',
                name: 'tontine-detail',
                builder: (context, state) {
                  final id = state.pathParameters['id']!;
                  return TontineDetailScreen(tontineId: id);
                },
              ),
            ],
          ),
          GoRoute(
            path: '/profile',
            name: 'profile',
            routes: [
              GoRoute(
                path: 'history',
                name: 'history',
                builder: (context, state) => const DeclarationHistoryScreen(),
              ),
            ],
            builder: (context, state) => const ProfileScreen(),
          ),
        ],
      ),
    ],
  );
});

/// Largeur à partir de laquelle on bascule vers la navigation "grand écran"
/// (portail web) : NavigationRail + zone de contenu centrée, plutôt que la
/// barre de navigation basse pensée pour mobile.
const double kWideLayoutBreakpoint = 800;

/// Shell de navigation adaptatif : barre basse sur mobile, rail latéral +
/// contenu centré sur grand écran (web/desktop).
class MainShell extends StatelessWidget {
  final Widget child;

  const MainShell({super.key, required this.child});

  static const _destinations = [
    (icon: Icons.home_outlined, selectedIcon: Icons.home, label: 'Accueil'),
    (icon: Icons.groups_outlined, selectedIcon: Icons.groups, label: 'Tontines'),
    (icon: Icons.person_outline, selectedIcon: Icons.person, label: 'Profil'),
  ];

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.sizeOf(context).width >= kWideLayoutBreakpoint;
    final selectedIndex = _calculateSelectedIndex(context);

    if (!isWide) {
      return Scaffold(
        body: child,
        bottomNavigationBar: NavigationBar(
          selectedIndex: selectedIndex,
          onDestinationSelected: (index) => _onItemTapped(index, context),
          destinations: [
            for (final d in _destinations)
              NavigationDestination(
                icon: Icon(d.icon),
                selectedIcon: Icon(d.selectedIcon),
                label: d.label,
              ),
          ],
        ),
      );
    }

    return Scaffold(
      body: Row(
        children: [
          NavigationRail(
            selectedIndex: selectedIndex,
            onDestinationSelected: (index) => _onItemTapped(index, context),
            labelType: NavigationRailLabelType.all,
            leading: Padding(
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: SvgPicture.asset(
                Theme.of(context).brightness == Brightness.dark
                    ? 'assets/images/logo_mark_white.svg'
                    : 'assets/images/logo_mark.svg',
                width: 36,
                height: 36,
                semanticsLabel: 'Likelemba',
              ),
            ),
            destinations: [
              for (final d in _destinations)
                NavigationRailDestination(
                  icon: Icon(d.icon),
                  selectedIcon: Icon(d.selectedIcon),
                  label: Text(d.label),
                ),
            ],
          ),
          const VerticalDivider(width: 1),
          Expanded(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1100),
                child: child,
              ),
            ),
          ),
        ],
      ),
    );
  }

  int _calculateSelectedIndex(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    if (location.startsWith('/home')) return 0;
    if (location.startsWith('/tontines')) return 1;
    if (location.startsWith('/profile')) return 2;
    return 0;
  }

  void _onItemTapped(int index, BuildContext context) {
    switch (index) {
      case 0:
        context.goNamed('home');
        break;
      case 1:
        context.goNamed('tontines');
        break;
      case 2:
        context.goNamed('profile');
        break;
    }
  }
}
