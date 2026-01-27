import 'package:flutter/material.dart';

/// Service de simulation des notifications SMS/Push pour Likelemba
class NotificationService {
  static final NotificationService _instance = NotificationService._internal();
  factory NotificationService() => _instance;
  NotificationService._internal();

  /// Simule l'envoi d'une notification push
  Future<void> sendPushNotification({
    required String title,
    required String body,
    String? userId,
  }) async {
    // Dans un vrai projet, on utiliserait Firebase Cloud Messaging (FCM)
    debugPrint('🔔 [PUSH] À: $userId | $title: $body');
    
    // Simulation d'un délai réseau
    await Future.delayed(const Duration(milliseconds: 500));
  }

  /// Simule l'envoi d'un SMS (via Africa's Talking ou Twilio en RDC)
  Future<void> sendSMS({
    required String phoneNumber,
    required String message,
  }) async {
    debugPrint('📱 [SMS] À: $phoneNumber | Message: $message');
    
    // Simulation d'un délai réseau
    await Future.delayed(const Duration(milliseconds: 800));
  }

  /// Notification de rappel de cotisation (J-1)
  Future<void> sendContributionReminder({
    required String phoneNumber,
    required String tontineName,
    required double amount,
    required DateTime dueDate,
  }) async {
    final String message = 'Rappel Likelemba : Votre cotisation de \$amount\\\$ pour "\$tontineName" est attendue demain. Merci de régulariser via l\'application.';
    
    await sendSMS(phoneNumber: phoneNumber, message: message);
    await sendPushNotification(
      title: 'Rappel de cotisation',
      body: 'N\'oubliez pas votre cotisation pour \$tontineName demain !',
    );
  }

  /// Notification de confirmation de paiement reçu
  Future<void> sendPaymentConfirmation({
    required String phoneNumber,
    required String tontineName,
    required double amount,
  }) async {
    final String message = 'Likelemba : Votre paiement de \$amount\\\$ pour la tontine "\$tontineName" a été confirmé. Merci !';
    
    await sendSMS(phoneNumber: phoneNumber, message: message);
    await sendPushNotification(
      title: 'Paiement confirmé',
      body: 'Votre cotisation pour \$tontineName a bien été reçue.',
    );
  }

  /// Notification de redistribution (Pot reçu)
  Future<void> sendPayoutNotification({
    required String phoneNumber,
    required String tontineName,
    required double netAmount,
  }) async {
    final String message = 'Félicitations ! Vous venez de recevoir le pot de "\$tontineName" d\'un montant de \$netAmount\\\$ sur votre compte Mobile Money via Likelemba.';
    
    await sendSMS(phoneNumber: phoneNumber, message: message);
    await sendPushNotification(
      title: 'Pot reçu ! 💰',
      body: 'Vous avez reçu \$netAmount\\\$ de la tontine \$tontineName.',
    );
  }
}
