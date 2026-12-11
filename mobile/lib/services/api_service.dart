import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:fluttertoast/fluttertoast.dart';
import '../utils/router.dart';

/// Configuration de l'API
class ApiConfig {
  // URL de production sur Render
  static const String baseUrl = 'https://likelemba-7au3.onrender.com';

  // Pour l'émulateur Android ou appareil physique en local (développement)
  // static const String baseUrl = 'http://192.168.1.103:3000';
  // static const String baseUrl = 'http://10.0.2.2:3000';

  static const Duration connectTimeout = Duration(seconds: 30);
  static const Duration receiveTimeout = Duration(seconds: 30);
}

/// Provider pour le service API
final apiServiceProvider = Provider<ApiService>((ref) {
  return ApiService(ref);
});

/// Service principal pour les appels API
class ApiService {
  late final Dio _dio;
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final Ref _ref;

  ApiService(this._ref) {
    _dio = Dio(BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: ApiConfig.connectTimeout,
      receiveTimeout: ApiConfig.receiveTimeout,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    ));

    // Intercepteur pour ajouter le token JWT
    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await _storage.read(key: 'jwt_token');
        if (token != null) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        return handler.next(options);
      },
      onError: (error, handler) {
        // Un 401 générique ("Unauthorized", sans message métier) signifie que
        // le token lui-même est absent/invalide/expiré (rejeté par le garde
        // JWT avant même d'atteindre le contrôleur) — à distinguer d'un 401
        // métier (PIN incorrect, identifiants invalides...) qui a son propre
        // message spécifique et sa propre gestion d'erreur dans chaque écran.
        final data = error.response?.data;
        final isSessionExpired = error.response?.statusCode == 401 &&
            data is Map &&
            data['message'] == 'Unauthorized';

        if (isSessionExpired) {
          _storage.delete(key: 'jwt_token');
          Fluttertoast.showToast(msg: 'Session expirée, veuillez vous reconnecter.');
          _ref.read(routerProvider).goNamed('login');
        }

        return handler.next(error);
      },
    ));
  }

  // ==================== AUTH ====================

  /// Inscription d'un nouvel utilisateur
  Future<Map<String, dynamic>> register({
    required String phoneNumber,
    required String fullName,
    required String pin,
  }) async {
    final response = await _dio.post('/auth/register', data: {
      'phone_number': phoneNumber,
      'full_name': fullName,
      'pin': pin,
    });

    // Si l'API exige la vérification du numéro, aucun jeton n'est renvoyé
    // ici : il arrive après verifyPhone(). Sinon le compte est actif tout de
    // suite.
    await _saveToken(response.data);
    return response.data;
  }

  /// Vérification du numéro avec le code reçu : renvoie le jeton de session.
  Future<Map<String, dynamic>> verifyPhone({
    required String phoneNumber,
    required String otp,
  }) async {
    final response = await _dio.post('/auth/verify-phone', data: {
      'phone_number': phoneNumber,
      'otp': otp,
    });
    await _saveToken(response.data);
    return response.data;
  }

  /// Renvoyer le code de vérification du numéro.
  Future<Map<String, dynamic>> resendVerification({
    required String phoneNumber,
  }) async {
    final response = await _dio.post('/auth/resend-verification', data: {
      'phone_number': phoneNumber,
    });
    return response.data;
  }

  /// Enregistre le jeton s'il est présent dans la réponse.
  Future<void> _saveToken(dynamic data) async {
    if (data is Map && data['access_token'] is String) {
      await _storage.write(key: 'jwt_token', value: data['access_token'] as String);
    }
  }

  /// Connexion d'un utilisateur
  Future<Map<String, dynamic>> login({
    required String phoneNumber,
    required String pin,
  }) async {
    final response = await _dio.post('/auth/login', data: {
      'phone_number': phoneNumber,
      'pin': pin,
    });

    await _saveToken(response.data);
    return response.data;
  }

  /// Vérification OTP
  Future<Map<String, dynamic>> verifyOtp({
    required String phoneNumber,
    required String otp,
  }) async {
    final response = await _dio.post('/auth/verify-otp', data: {
      'phone_number': phoneNumber,
      'otp': otp,
    });
    return response.data;
  }

  /// Déconnexion
  Future<void> logout() async {
    await _storage.delete(key: 'jwt_token');
  }

  /// Demander la réinitialisation du PIN (envoi OTP)
  Future<Map<String, dynamic>> requestResetPin({
    required String phoneNumber,
  }) async {
    final response = await _dio.post('/auth/request-reset-pin', data: {
      'phone_number': phoneNumber,
    });
    return response.data;
  }

  /// Réinitialiser le PIN avec OTP
  Future<Map<String, dynamic>> resetPin({
    required String phoneNumber,
    required String otp,
    required String newPin,
  }) async {
    final response = await _dio.post('/auth/reset-pin', data: {
      'phone_number': phoneNumber,
      'otp': otp,
      'new_pin': newPin,
    });
    return response.data;
  }

  // ==================== USER ====================

  /// Récupérer le profil de l'utilisateur connecté
  Future<Map<String, dynamic>> getProfile() async {
    final response = await _dio.get('/users/me');
    return response.data;
  }

  /// Mettre à jour le profil
  Future<Map<String, dynamic>> updateProfile({
    String? fullName,
    String? profilePhotoUrl,
  }) async {
    final response = await _dio.patch('/users/me', data: {
      if (fullName != null) 'full_name': fullName,
      if (profilePhotoUrl != null) 'profile_photo_url': profilePhotoUrl,
    });
    return response.data;
  }

  /// Mettre à jour le PIN
  Future<Map<String, dynamic>> updatePin({
    required String currentPin,
    required String newPin,
  }) async {
    final response = await _dio.patch('/users/update-pin', data: {
      'current_pin': currentPin,
      'new_pin': newPin,
    });
    // L'API révoque les anciens jetons et en renvoie un nouveau : sans cet
    // enregistrement, la session en cours serait coupée à l'appel suivant.
    await _saveToken(response.data);
    return response.data;
  }

  // ==================== TONTINES ====================

  /// Créer une nouvelle tontine
  Future<Map<String, dynamic>> createTontine({
    required String name,
    String? description,
    required double amountPerMember,
    required String currency,
    required String frequency,
    required String selectionMethod,
    required String timezone,
    int? graceDays,
  }) async {
    final response = await _dio.post('/tontines', data: {
      'name': name,
      'description': description,
      'amount_per_member': amountPerMember,
      'currency': currency,
      'frequency': frequency,
      'selection_method': selectionMethod,
      'timezone': timezone,
      if (graceDays != null) 'grace_days': graceDays,
    });
    return response.data;
  }

  /// Lister les tontines de l'utilisateur (liste complète, non filtrée,
  /// utilisée pour les écrans qui ont besoin de tout : stats d'accueil, etc.)
  Future<List<dynamic>> getTontines() async {
    final response = await _dio.get('/tontines');
    return response.data['data'] as List<dynamic>;
  }

  /// Lister les tontines avec pagination et filtres (onglets, recherche, année)
  Future<Map<String, dynamic>> getTontinesFiltered({
    int page = 1,
    int limit = 20,
    List<String>? status,
    String? search,
    int? year,
  }) async {
    final response = await _dio.get('/tontines', queryParameters: {
      'page': page,
      'limit': limit,
      if (status != null && status.isNotEmpty) 'status': status.join(','),
      if (search != null && search.isNotEmpty) 'search': search,
      if (year != null) 'year': year,
    });
    return response.data;
  }

  /// Détails d'une tontine
  Future<Map<String, dynamic>> getTontineDetails(String id) async {
    final response = await _dio.get('/tontines/$id');
    return response.data;
  }

  /// Rejoindre une tontine
  Future<Map<String, dynamic>> joinTontine(String inviteCode) async {
    final response = await _dio.post('/tontines/join', data: {
      'inviteCode': inviteCode,
    });
    return response.data;
  }

  /// Aperçu d'une tontine à partir de son code, pour confirmation avant
  /// adhésion (nom, montant, fréquence, nombre de membres)
  Future<Map<String, dynamic>> previewTontineByCode(String inviteCode) async {
    final response = await _dio.get('/tontines/preview/$inviteCode');
    return response.data;
  }

  /// Régénérer le code/lien d'invitation (admin uniquement) : invalide
  /// immédiatement l'ancien code
  Future<Map<String, dynamic>> regenerateInviteCode(String tontineId) async {
    final response = await _dio.post('/tontines/$tontineId/regenerate-invite');
    return response.data;
  }

  /// Quitter une tontine de son propre chef (membres non-admin uniquement)
  Future<void> leaveTontine(String tontineId) async {
    await _dio.post('/tontines/$tontineId/leave');
  }

  /// Démarrer une tontine (admin uniquement)
  Future<Map<String, dynamic>> startTontine(String id) async {
    final response = await _dio.post('/tontines/$id/start');
    return response.data;
  }

  /// Mettre à jour une tontine (admin uniquement)
  Future<Map<String, dynamic>> updateTontine(String id, Map<String, dynamic> data) async {
    final response = await _dio.patch('/tontines/$id', data: data);
    return response.data;
  }

  /// Retirer un membre d'une tontine (admin uniquement)
  Future<void> removeMember(String tontineId, String memberId) async {
    await _dio.delete('/tontines/$tontineId/members/$memberId');
  }

  /// Supprimer une tontine (créateur uniquement)
  Future<void> deleteTontine(String id) async {
    await _dio.delete('/tontines/$id');
  }

  // ==================== CYCLES ====================

  /// Détails d'un cycle
  Future<Map<String, dynamic>> getCycleDetails(String cycleId) async {
    final response = await _dio.get('/cycles/$cycleId');
    return response.data;
  }

  // ==================== PAYMENTS ====================

  /// Initier une cotisation
  Future<Map<String, dynamic>> initiateContribution({
    required String cycleId,
    required double amount,
    required String phoneNumber,
    required String pin,
  }) async {
    final response = await _dio.post('/payments/contribute', data: {
      'cycleId': cycleId,
      'amount': amount,
      'phoneNumber': phoneNumber,
      'pin': pin,
    });
    return response.data;
  }

  /// Initier le versement du pot (montant, bénéficiaire et numéro sont
  /// calculés côté serveur à partir du cycle, jamais fournis par le client)
  Future<Map<String, dynamic>> initiatePayout({
    required String cycleId,
    required String pin,
  }) async {
    final response = await _dio.post('/payments/payout', data: {
      'cycleId': cycleId,
      'pin': pin,
    });
    return response.data;
  }

  /// Estimer les frais
  Future<Map<String, dynamic>> estimateFees({
    required double amount,
    required String type,
    required int memberCount,
  }) async {
    final response = await _dio.get('/payments/estimate-fees', queryParameters: {
      'amount': amount.toString(),
      'type': type,
      'memberCount': memberCount.toString(),
    });
    return response.data;
  }

  /// Récupérer l'historique paginé, filtrable par année (archivage)
  Future<Map<String, dynamic>> getTransactionsFiltered({
    int page = 1,
    int limit = 50,
    int? year,
  }) async {
    final response = await _dio.get('/payments/my-transactions', queryParameters: {
      'page': page,
      'limit': limit,
      if (year != null) 'year': year,
    });
    return response.data;
  }
}
