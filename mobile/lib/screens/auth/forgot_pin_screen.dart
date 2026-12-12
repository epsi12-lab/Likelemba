import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../widgets/phone_input.dart';
import '../../utils/pin_validator.dart';
import '../../utils/links.dart';

class ForgotPinScreen extends ConsumerStatefulWidget {
  const ForgotPinScreen({super.key});

  @override
  ConsumerState<ForgotPinScreen> createState() => _ForgotPinScreenState();
}

/// Envoi du code par SMS. Désactivé tant que la vérification des numéros
/// n'est pas en service : pendant le pilote, le code vient du support.
const bool kSmsPinResetEnabled = false;

class _ForgotPinScreenState extends ConsumerState<ForgotPinScreen> {
  final _formKey = GlobalKey<FormState>();
  final _phone = PhoneInputController();
  bool _isLoading = false;

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  /// Le membre a reçu un code du support : il passe directement à la saisie.
  void _haveSupportCode() {
    if (!_formKey.currentState!.validate()) return;
    context.pushNamed('reset-pin', extra: _phone.e164);
  }

  Future<void> _handleRequestOtp() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      // Dans le MVP, on réutilise la logique OTP existante
      // ou on appelle un endpoint dédié forgot-pin
      await ref.read(apiServiceProvider).requestResetPin(
            phoneNumber: _phone.e164,
          );
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Code de vérification envoyé par SMS')),
        );
        context.pushNamed('reset-pin', extra: _phone.e164);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e))),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Code PIN oublié'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                kSmsPinResetEnabled
                    ? 'Entrez votre numéro de téléphone pour recevoir un code de réinitialisation.'
                    : 'Écrivez au support depuis le numéro de votre compte : nous vous renverrons un code '
                        'sur le même fil. Saisissez ensuite votre numéro ici, puis le code.',
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              const SizedBox(height: 24),
              const SupportHint(),
              const SizedBox(height: 24),
              PhoneInput(controller: _phone),
              const SizedBox(height: 24),
              if (kSmsPinResetEnabled) ...[
                FilledButton(
                  onPressed: _isLoading ? null : _handleRequestOtp,
                  child: _isLoading
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Recevoir un code par SMS'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(onPressed: _haveSupportCode, child: const Text('J’ai un code du support')),
              ] else
                FilledButton(onPressed: _haveSupportCode, child: const Text('J’ai un code du support')),
            ],
          ),
        ),
      ),
    );
  }
}

class ResetPinScreen extends ConsumerStatefulWidget {
  final String phoneNumber;
  const ResetPinScreen({super.key, required this.phoneNumber});

  @override
  ConsumerState<ResetPinScreen> createState() => _ResetPinScreenState();
}

class _ResetPinScreenState extends ConsumerState<ResetPinScreen> {
  final _formKey = GlobalKey<FormState>();
  final _otpController = TextEditingController();
  final _pinController = TextEditingController();
  final _confirmPinController = TextEditingController();
  bool _isLoading = false;
  bool _obscurePin = true;

  @override
  void dispose() {
    _otpController.dispose();
    _pinController.dispose();
    _confirmPinController.dispose();
    super.dispose();
  }

  Future<void> _handleReset() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      await ref.read(apiServiceProvider).resetPin(
            phoneNumber: widget.phoneNumber,
            otp: _otpController.text,
            newPin: _pinController.text,
          );
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Votre PIN a été réinitialisé avec succès')),
        );
        context.goNamed('login');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e))),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Nouveau PIN'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Compte ${widget.phoneNumber}',
                style: const TextStyle(fontWeight: FontWeight.bold),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 4),
              Text(
                'Saisissez le code à 6 chiffres reçu du support, puis choisissez un nouveau PIN. '
                'Le code ne sert qu’une fois et expire au bout de quelques minutes.',
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: _otpController,
                keyboardType: TextInputType.number,
                maxLength: 6,
                decoration: const InputDecoration(
                  labelText: 'Code reçu (6 chiffres)',
                  prefixIcon: Icon(Icons.security),
                  counterText: '',
                ),
                validator: validateOtp,
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _pinController,
                keyboardType: TextInputType.number,
                obscureText: _obscurePin,
                maxLength: 6,
                decoration: InputDecoration(
                  labelText: 'Nouveau code PIN (6 chiffres)',
                  prefixIcon: const Icon(Icons.lock),
                  counterText: '',
                  suffixIcon: IconButton(
                    icon: Icon(_obscurePin ? Icons.visibility : Icons.visibility_off),
                    onPressed: () => setState(() => _obscurePin = !_obscurePin),
                  ),
                ),
                validator: validateNewPin,
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _confirmPinController,
                keyboardType: TextInputType.number,
                obscureText: _obscurePin,
                maxLength: 6,
                decoration: const InputDecoration(
                  labelText: 'Confirmer le nouveau PIN',
                  prefixIcon: Icon(Icons.lock_outline),
                  counterText: '',
                ),
                validator: (value) {
                  if (value != _pinController.text) {
                    return 'Les codes ne correspondent pas';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 32),
              ElevatedButton(
                onPressed: _isLoading ? null : _handleReset,
                child: _isLoading
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Réinitialiser le PIN'),
              ),
              const SizedBox(height: 24),
              const SupportHint(),
            ],
          ),
        ),
      ),
    );
  }
}

/// Recours quand le code n'arrive pas (pendant le pilote, aucun SMS n'est
/// encore envoyé) : écrire à l'équipe, sans jamais donner son PIN.
class SupportHint extends StatelessWidget {
  const SupportHint({super.key});

  /// Message prérempli : la demande part du numéro du compte, seule preuve
  /// acceptée par le support tant que les numéros ne sont pas vérifiés.
  static String get _whatsAppUrl {
    final digits = SiteLinks.supportPhone.replaceAll(RegExp(r'[^0-9]'), '');
    final text = Uri.encodeComponent(
      'Bonjour, j’ai oublié mon code PIN Likelemba. Je vous écris depuis le numéro de mon compte.',
    );
    return 'https://wa.me/$digits?text=$text';
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Contacter le support', style: text.titleSmall),
          const SizedBox(height: 4),
          Text(
            'Écrivez-nous sur WhatsApp depuis le numéro de votre compte : c’est ainsi que nous vérifions '
            'que la demande vient bien de vous. Nous ne vous demanderons jamais votre code PIN.',
            style: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
          ),
          const SizedBox(height: 8),
          FilledButton.tonalIcon(
            onPressed: () => openLink(context, _whatsAppUrl),
            icon: const Icon(Icons.chat_outlined),
            label: const Text('Écrire sur WhatsApp'),
          ),
          TextButton(
            style: TextButton.styleFrom(padding: EdgeInsets.zero),
            onPressed: () => openLink(context, 'sms:${SiteLinks.supportPhone}'),
            child: Text('Pas de WhatsApp ? SMS au ${SiteLinks.supportPhoneLabel}'),
          ),
        ],
      ),
    );
  }
}
