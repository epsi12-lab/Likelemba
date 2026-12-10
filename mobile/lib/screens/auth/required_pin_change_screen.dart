import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/pin_validator.dart';

/// Affiché après la connexion d'un compte qui a encore un PIN à 4 chiffres :
/// le nouveau PIN doit en compter 6. Le PIN actuel, qui vient d'être saisi
/// à la connexion, est transmis en mémoire uniquement.
class RequiredPinChangeScreen extends ConsumerStatefulWidget {
  final String currentPin;
  const RequiredPinChangeScreen({super.key, required this.currentPin});

  @override
  ConsumerState<RequiredPinChangeScreen> createState() =>
      _RequiredPinChangeScreenState();
}

class _RequiredPinChangeScreenState
    extends ConsumerState<RequiredPinChangeScreen> {
  final _formKey = GlobalKey<FormState>();
  final _pinController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _isLoading = false;
  bool _obscure = true;

  @override
  void dispose() {
    _pinController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _isLoading = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(apiServiceProvider).updatePin(
            currentPin: widget.currentPin,
            newPin: _pinController.text,
          );
      if (!mounted) return;
      messenger.showSnackBar(
        const SnackBar(content: Text('Nouveau PIN enregistré')),
      );
      context.goNamed('home');
    } catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de changer le PIN.'))),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Nouveau PIN'),
        automaticallyImplyLeading: false,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Pour mieux protéger votre compte, le PIN compte désormais 6 chiffres. '
                'Choisissez-en un nouveau pour continuer.',
                style: TextStyle(fontSize: 16),
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: _pinController,
                keyboardType: TextInputType.number,
                obscureText: _obscure,
                maxLength: 6,
                decoration: InputDecoration(
                  labelText: 'Nouveau PIN (6 chiffres)',
                  prefixIcon: const Icon(Icons.lock),
                  counterText: '',
                  suffixIcon: IconButton(
                    icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
                ),
                validator: validateNewPin,
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _confirmController,
                keyboardType: TextInputType.number,
                obscureText: _obscure,
                maxLength: 6,
                decoration: const InputDecoration(
                  labelText: 'Confirmer le nouveau PIN',
                  prefixIcon: Icon(Icons.lock_outline),
                  counterText: '',
                ),
                validator: (value) => value != _pinController.text
                    ? 'Les PIN ne correspondent pas'
                    : null,
              ),
              const SizedBox(height: 32),
              ElevatedButton(
                onPressed: _isLoading ? null : _handleSubmit,
                child: _isLoading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Enregistrer'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
