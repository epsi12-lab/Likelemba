import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/pin_validator.dart';

/// Saisie du code reçu par SMS ou WhatsApp pour prouver que l'on possède le
/// numéro. Affiché après l'inscription, ou à la connexion d'un compte dont le
/// numéro n'a pas encore été vérifié.
class VerifyPhoneScreen extends ConsumerStatefulWidget {
  final String phoneNumber;
  const VerifyPhoneScreen({super.key, required this.phoneNumber});

  @override
  ConsumerState<VerifyPhoneScreen> createState() => _VerifyPhoneScreenState();
}

class _VerifyPhoneScreenState extends ConsumerState<VerifyPhoneScreen> {
  /// Même délai que l'API entre deux envois de code.
  static const _resendDelaySeconds = 60;

  final _formKey = GlobalKey<FormState>();
  final _otpController = TextEditingController();
  bool _isLoading = false;
  int _secondsBeforeResend = _resendDelaySeconds;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startResendTimer();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _otpController.dispose();
    super.dispose();
  }

  void _startResendTimer() {
    _timer?.cancel();
    setState(() => _secondsBeforeResend = _resendDelaySeconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      setState(() => _secondsBeforeResend--);
      if (_secondsBeforeResend <= 0) timer.cancel();
    });
  }

  Future<void> _handleVerify() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _isLoading = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(apiServiceProvider).verifyPhone(
            phoneNumber: widget.phoneNumber,
            otp: _otpController.text,
          );
      if (!mounted) return;
      messenger.showSnackBar(
        const SnackBar(content: Text('Numéro vérifié, bienvenue sur Likelemba')),
      );
      context.goNamed('home');
    } catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(apiErrorMessage(e, fallback: 'Code invalide ou expiré.'))),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _handleResend() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(apiServiceProvider).resendVerification(
            phoneNumber: widget.phoneNumber,
          );
      messenger.showSnackBar(
        const SnackBar(content: Text('Un nouveau code a été envoyé')),
      );
      _startResendTimer();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(apiErrorMessage(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Vérifier mon numéro')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Saisissez le code à 6 chiffres envoyé au ${widget.phoneNumber}.',
                style: const TextStyle(fontSize: 16),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: _otpController,
                keyboardType: TextInputType.number,
                maxLength: 6,
                autofocus: true,
                decoration: const InputDecoration(
                  labelText: 'Code de vérification',
                  prefixIcon: Icon(Icons.sms_outlined),
                  counterText: '',
                ),
                validator: validateOtp,
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: _isLoading ? null : _handleVerify,
                child: _isLoading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Vérifier'),
              ),
              const SizedBox(height: 16),
              TextButton(
                onPressed: _secondsBeforeResend > 0 ? null : _handleResend,
                child: Text(
                  _secondsBeforeResend > 0
                      ? 'Renvoyer le code dans $_secondsBeforeResend s'
                      : 'Renvoyer le code',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
