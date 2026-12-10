import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/phone_validator.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _phoneController = TextEditingController(text: '+243');
  final _pinController = TextEditingController();
  bool _isLoading = false;
  bool _obscurePin = true;

  @override
  void dispose() {
    _phoneController.dispose();
    _pinController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      final phone = _phoneController.text.replaceAll(RegExp(r'[\s-]'), '');
      final result = await ref.read(apiServiceProvider).login(
            phoneNumber: phone,
            pin: _pinController.text,
          );

      if (!mounted) return;
      if (result['must_change_pin'] == true) {
        // Ancien PIN à 4 chiffres : passage obligatoire à 6 chiffres.
        context.goNamed('required-pin-change', extra: _pinController.text);
      } else {
        context.goNamed('home');
      }
    } catch (e) {
      final data = e is DioException ? e.response?.data : null;
      if (mounted && data is Map && data['code'] == 'PHONE_NOT_VERIFIED') {
        // Le PIN est bon mais le numéro n'a jamais été vérifié : l'API vient
        // d'envoyer un code.
        context.goNamed(
          'verify-phone',
          extra: _phoneController.text.replaceAll(RegExp(r'[\s-]'), ''),
        );
        return;
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(apiErrorMessage(e, fallback: 'Numéro de téléphone ou code PIN incorrect.')),
            backgroundColor: Colors.red,
          ),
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
      backgroundColor: Colors.white,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: 60),
                
                // Logo et titre
                Center(
                  child: SvgPicture.asset(
                    'assets/images/logo_full.svg',
                    height: 180,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'Gérez vos tontines en toute confiance',
                  style: Theme.of(context).textTheme.bodyMedium,
                  textAlign: TextAlign.center,
                ),
                
                const SizedBox(height: 48),
                
                // Champ numéro de téléphone
                TextFormField(
                  controller: _phoneController,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(
                    labelText: 'Numéro de téléphone',
                    hintText: '+243 XXX XXX XXX',
                    prefixIcon: Icon(Icons.phone),
                  ),
                  validator: validateCongoPhone,
                ),
                
                const SizedBox(height: 16),
                
                // Champ PIN
                TextFormField(
                  controller: _pinController,
                  keyboardType: TextInputType.number,
                  obscureText: _obscurePin,
                  maxLength: 6,
                  decoration: InputDecoration(
                    labelText: 'Code PIN',
                    prefixIcon: const Icon(Icons.lock),
                    suffixIcon: IconButton(
                      icon: Icon(
                        _obscurePin ? Icons.visibility : Icons.visibility_off,
                      ),
                      onPressed: () {
                        setState(() => _obscurePin = !_obscurePin);
                      },
                    ),
                    counterText: '',
                  ),
                  validator: (value) {
                    if (value == null || value.isEmpty) {
                      return 'Veuillez entrer votre PIN';
                    }
                    if (value.length < 4) {
                      return 'Le PIN doit contenir au moins 4 chiffres';
                    }
                    return null;
                  },
                ),
                
                const SizedBox(height: 24),
                
                // Lien PIN oublié
                TextButton(
                  onPressed: () => context.pushNamed('forgot-pin'),
                  child: const Text('Code PIN oublié ?'),
                ),

                const SizedBox(height: 8),
                
                // Bouton de connexion
                ElevatedButton(
                  onPressed: _isLoading ? null : _handleLogin,
                  child: _isLoading
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Se connecter'),
                ),
                
                const SizedBox(height: 16),
                
                // Lien vers inscription
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Text('Pas encore de compte ?'),
                    TextButton(
                      onPressed: () => context.goNamed('register'),
                      child: const Text('S\'inscrire'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
