import 'dart:typed_data';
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
  }) async {
    final response = await _dio.patch('/users/me', data: {
      if (fullName != null) 'full_name': fullName,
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
    final response = await _dio.get('/tontines/preview/${Uri.encodeComponent(inviteCode.trim())}');
    return response.data;
  }

  /// Mes demandes d'adhésion en attente de l'administrateur.
  /// Saison suivante d'une tontine terminée (administrateur).
  Future<Map<String, dynamic>> relaunchTontine(String tontineId) async {
    final response = await _dio.post('/tontines/$tontineId/relaunch');
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// Mes invitations à une nouvelle saison, en attente de réponse.
  Future<List<dynamic>> getMySeasonInvitations() async {
    final response = await _dio.get('/tontines/season-invitations/mine');
    return response.data as List<dynamic>;
  }

  /// Réponse à une invitation de saison ; renvoie l'identifiant de la saison.
  Future<String?> answerSeasonInvitation(String invitationId, {required bool accept}) async {
    final response = await _dio.post('/tontines/season-invitations/$invitationId/${accept ? 'accept' : 'decline'}');
    return (response.data as Map?)?['tontine_id'] as String?;
  }

  /// Réponses des anciens membres à la nouvelle saison (administrateur).
  Future<List<dynamic>> getSeasonInvitations(String tontineId) async {
    final response = await _dio.get('/tontines/$tontineId/season-invitations');
    return response.data as List<dynamic>;
  }

  Future<List<dynamic>> getMyJoinRequests() async {
    final response = await _dio.get('/tontines/join-requests/mine');
    return response.data as List<dynamic>;
  }

  /// Demandes d'adhésion d'une tontine (administrateur).
  Future<List<dynamic>> getJoinRequests(String tontineId) async {
    final response = await _dio.get('/tontines/$tontineId/join-requests');
    return response.data as List<dynamic>;
  }

  Future<void> decideJoinRequest(String requestId, {required bool accept}) async {
    await _dio.post('/tontines/join-requests/$requestId/${accept ? 'accept' : 'decline'}');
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

  // ==================== DÉCLARATIONS ====================
  // L'argent ne passe jamais par Likelemba : chaque membre déclare son
  // versement, l'administrateur (ou le bénéficiaire pour l'admin) le valide.

  /// Tableau du tour : cagnotte, versements attendus, droits de l'utilisateur.
  Future<Map<String, dynamic>> getCycleBoard(String cycleId) async {
    final response = await _dio.get('/cycles/$cycleId/board');
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<Map<String, dynamic>> declarePayment({
    required String cycleId,
    required String method,
    required String paidOn,
    String? reference,
    String? note,
  }) async {
    final response = await _dio.post('/cycles/$cycleId/declarations', data: {
      'method': method,
      'paid_on': paidOn,
      if (reference != null && reference.isNotEmpty) 'reference': reference,
      if (note != null && note.isNotEmpty) 'note': note,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<Map<String, dynamic>> updateDeclaration(
    String id, {
    String? method,
    String? paidOn,
    String? reference,
    String? note,
  }) async {
    final response = await _dio.patch('/declarations/$id', data: {
      if (method != null) 'method': method,
      if (paidOn != null) 'paid_on': paidOn,
      if (reference != null) 'reference': reference,
      if (note != null) 'note': note,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<void> validateDeclaration(String id) => _dio.post('/declarations/$id/validate');

  Future<void> refuseDeclaration(String id, String reason) =>
      _dio.post('/declarations/$id/refuse', data: {'reason': reason});

  Future<void> requestDeclarationInfo(String id, String reason) =>
      _dio.post('/declarations/$id/request-info', data: {'reason': reason});

  Future<void> disputeDeclaration(String id, String reason) =>
      _dio.post('/declarations/$id/dispute', data: {'reason': reason});

  Future<List<dynamic>> getDeclarationComments(String id) async {
    final response = await _dio.get('/declarations/$id/comments');
    return response.data as List<dynamic>;
  }

  Future<void> addDeclarationComment(String id, String body) =>
      _dio.post('/declarations/$id/comments', data: {'body': body});

  /// Le bénéficiaire confirme avoir reçu la cagnotte.
  Future<void> confirmReceipt(String cycleId) => _dio.post('/cycles/$cycleId/confirm-receipt');

  /// L'administrateur clôt le tour ; le tour suivant commence.
  Future<Map<String, dynamic>> closeCycle(String cycleId) async {
    final response = await _dio.post('/cycles/$cycleId/close');
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// Déclarations qui attendent une décision de l'utilisateur.
  Future<List<dynamic>> getDeclarationsToReview() async {
    final response = await _dio.get('/declarations/to-review');
    return response.data as List<dynamic>;
  }

  /// Historique de mes déclarations, filtrable par année (archivage).
  Future<Map<String, dynamic>> getMyDeclarations({int page = 1, int limit = 100, int? year}) async {
    final response = await _dio.get('/declarations/mine', queryParameters: {
      'page': page,
      'limit': limit,
      if (year != null) 'year': year,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// Toutes mes déclarations d'une année (ou de tout l'historique), page
  /// après page : l'API en renvoie 100 au plus par appel.
  Future<List<dynamic>> getAllMyDeclarations({int? year}) async {
    final all = <dynamic>[];
    for (var page = 1; page <= 50; page++) {
      final result = await getMyDeclarations(page: page, limit: 100, year: year);
      final data = (result['data'] as List?) ?? const [];
      all.addAll(data);
      final total = (result['total'] as num?)?.toInt() ?? all.length;
      if (data.isEmpty || all.length >= total) break;
    }
    return all;
  }

  // ==================== PREUVES ET PHOTOS ====================

  /// Le Content-Type JSON par défaut ne convient pas à un envoi de fichier.
  Options _multipart(FormData form) => Options(contentType: 'multipart/form-data; boundary=${form.boundary}');

  /// Joint une photo à une déclaration (l'API la convertit et retire ses métadonnées).
  Future<Map<String, dynamic>> uploadProof(String declarationId, Uint8List bytes, {String filename = 'preuve.jpg'}) async {
    final form = FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: filename)});
    final response = await _dio.post('/declarations/$declarationId/proofs', data: form, options: _multipart(form));
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// Preuves d'une déclaration, avec des liens valables 10 minutes.
  Future<List<dynamic>> getProofs(String declarationId) async {
    final response = await _dio.get('/declarations/$declarationId/proofs');
    return response.data as List<dynamic>;
  }

  Future<void> deleteProof(String declarationId, String proofId) =>
      _dio.delete('/declarations/$declarationId/proofs/$proofId');

  Future<Map<String, dynamic>> uploadAvatar(Uint8List bytes, {String filename = 'photo.jpg'}) async {
    final form = FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: filename)});
    final response = await _dio.put('/users/me/avatar', data: form, options: _multipart(form));
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<void> deleteAvatar() => _dio.delete('/users/me/avatar');

  /// Suppression définitive du compte, confirmée par le PIN. En cas de
  /// succès, la session locale est effacée.
  Future<void> deleteAccount({required String pin}) async {
    await _dio.delete('/users/me', data: {'pin': pin});
    await logout();
  }

  /// Ordre de passage choisi par l'administrateur (ordre fixe, avant le démarrage) :
  /// les autres membres, du premier au dernier tour.
  Future<void> setOrder(String tontineId, List<String> userIds) async {
    await _dio.put('/tontines/$tontineId/order', data: {'user_ids': userIds});
  }

  /// L'administrateur confie son rôle à un autre membre (PIN requis).
  Future<void> transferAdmin(String tontineId, String userId, {required String pin}) async {
    await _dio.post('/tontines/$tontineId/transfer-admin', data: {'user_id': userId, 'pin': pin});
  }

  /// Photo de profil d'un membre, relayée par l'API (null si aucune).
  Future<Uint8List?> getAvatarBytes(String userId) async {
    try {
      final response = await _dio.get<List<int>>(
        '/users/$userId/avatar',
        options: Options(responseType: ResponseType.bytes),
      );
      final data = response.data;
      return data == null ? null : Uint8List.fromList(data);
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      rethrow;
    }
  }

  // ==================== NOTIFICATIONS ====================

  Future<Map<String, dynamic>> getNotifications({int limit = 50, String? before}) async {
    final response = await _dio.get('/notifications', queryParameters: {
      'limit': limit,
      if (before != null) 'before': before,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// Enregistre le jeton push de cet appareil pour le compte connecté.
  Future<void> registerDevice(String token, String platform) =>
      _dio.post('/notifications/devices', data: {'token': token, 'platform': platform});

  /// À la déconnexion : l'appareil ne reçoit plus les notifications du compte.
  Future<void> unregisterDevice(String token) =>
      _dio.post('/notifications/devices/unregister', data: {'token': token});

  Future<int> getUnreadNotificationCount() async {
    final response = await _dio.get('/notifications/unread-count');
    return ((response.data as Map)['unread'] as num?)?.toInt() ?? 0;
  }

  Future<void> markNotificationRead(String id) => _dio.post('/notifications/$id/read');

  Future<void> markAllNotificationsRead() => _dio.post('/notifications/read-all');

  Future<Map<String, dynamic>> getNotificationSettings() async {
    final response = await _dio.get('/notifications/settings');
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<Map<String, dynamic>> updateNotificationSettings({bool? pushReminders, bool? pushActivity}) async {
    final response = await _dio.patch('/notifications/settings', data: {
      if (pushReminders != null) 'push_reminders': pushReminders,
      if (pushActivity != null) 'push_activity': pushActivity,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  // ==================== ÉCHANGES DE TOURS ====================

  Future<List<dynamic>> getSwaps(String tontineId) async {
    final response = await _dio.get('/tontines/$tontineId/swaps');
    return response.data as List<dynamic>;
  }

  Future<void> requestSwap(String tontineId, String targetUserId, {String? message}) =>
      _dio.post('/tontines/$tontineId/swaps', data: {
        'target_user_id': targetUserId,
        if (message != null && message.isNotEmpty) 'message': message,
      });

  Future<void> acceptSwap(String id) => _dio.post('/swaps/$id/accept');

  Future<void> declineSwap(String id, {String? reason}) =>
      _dio.post('/swaps/$id/decline', data: {if (reason != null && reason.isNotEmpty) 'reason': reason});

  Future<void> cancelSwap(String id) => _dio.post('/swaps/$id/cancel');

  Future<void> approveSwap(String id) => _dio.post('/swaps/$id/approve');

  Future<void> rejectSwap(String id, String reason) => _dio.post('/swaps/$id/reject', data: {'reason': reason});

  /// Fil d'activité d'une tontine, du plus récent au plus ancien.
  Future<List<dynamic>> getTontineActivity(String tontineId, {int limit = 30}) async {
    final response = await _dio.get('/tontines/$tontineId/activity', queryParameters: {'limit': limit});
    return response.data as List<dynamic>;
  }
}
