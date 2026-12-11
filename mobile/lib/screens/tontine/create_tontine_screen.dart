import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/user_provider.dart';
import '../../providers/tontine_provider.dart';
import '../../services/api_service.dart';
import '../../utils/api_error.dart';
import '../../utils/currency.dart';
import '../../utils/tontine_settings.dart';

class CreateTontineScreen extends ConsumerStatefulWidget {
  const CreateTontineScreen({super.key});

  @override
  ConsumerState<CreateTontineScreen> createState() => _CreateTontineScreenState();
}

class _CreateTontineScreenState extends ConsumerState<CreateTontineScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _amountController = TextEditingController();
  
  String _currency = 'EUR';
  String _timezone = 'Europe/Paris';
  int _graceDays = maxGraceDays;
  String _frequency = 'WEEKLY';
  String _selectionMethod = 'FIXED';
  bool _isLoading = false;

  @override
  void dispose() {
    _nameController.dispose();
    _descriptionController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _showConfirmationDialog() async {
    final amount = _parseAmount(_amountController.text)!;
    
    return showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Confirmer la création'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Récapitulatif de votre tontine :'),
            const SizedBox(height: 16),
            _buildSummaryRow('Nom', _nameController.text),
            _buildSummaryRow('Cotisation', formatMoney(amount, _currency)),
            _buildSummaryRow('Fréquence', _getFrequencyLabel(_frequency)),
            _buildSummaryRow('Attribution', _selectionMethod == 'FIXED' ? 'Ordre fixe' : 'Tirage au sort'),
            _buildSummaryRow('Fuseau horaire', timezoneLabel(_timezone)),
            _buildSummaryRow('Délai de grâce', graceDaysLabel(_graceDays)),
            const Divider(height: 24),
            Text(
              'À chaque tour, le bénéficiaire reçoit la cotisation de tous les autres membres : '
              '${formatMoney(amount, _currency)} × (nombre de membres − 1).',
              style: const TextStyle(fontSize: 12, fontStyle: FontStyle.italic),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Modifier'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(context);
              _handleCreate();
            },
            child: const Text('Confirmer'),
          ),
        ],
      ),
    );
  }

  double? _parseAmount(String text) => parseContribution(text);

  Widget _buildSummaryRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text('$label :', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }

  String _getFrequencyLabel(String value) {
    switch (value) {
      case 'DAILY': return 'Quotidien';
      case 'WEEKLY': return 'Hebdomadaire';
      case 'MONTHLY': return 'Mensuel';
      default: return value;
    }
  }

  Future<void> _handleCreate() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      await ref.read(apiServiceProvider).createTontine(
            name: _nameController.text,
            description: _descriptionController.text,
            amountPerMember: _parseAmount(_amountController.text)!,
            currency: _currency,
            timezone: _timezone,
            graceDays: _graceDays,
            frequency: _frequency,
            selectionMethod: _selectionMethod,
          );
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Tontine créée avec succès !')),
        );
        ref.invalidate(userTontinesProvider);
        ref.invalidate(tontineListProvider);
        context.goNamed('tontines');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(apiErrorMessage(e, fallback: 'Impossible de créer la tontine.'))),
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
        title: const Text('Créer une tontine'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Nom de la tontine
              TextFormField(
                controller: _nameController,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                  labelText: 'Nom de la tontine',
                  hintText: 'Ex: Famille Mbote',
                  prefixIcon: Icon(Icons.groups),
                ),
                validator: (value) {
                  if (value == null || value.isEmpty) {
                    return 'Veuillez entrer un nom';
                  }
                  if (value.length < 3) {
                    return 'Le nom doit contenir au moins 3 caractères';
                  }
                  return null;
                },
              ),
              
              const SizedBox(height: 16),
              
              // Description
              TextFormField(
                controller: _descriptionController,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Description (optionnel)',
                  hintText: 'Décrivez l\'objectif de cette tontine',
                  prefixIcon: Icon(Icons.description),
                  alignLabelWithHint: true,
                ),
              ),
              
              const SizedBox(height: 16),
              
              // Montant de cotisation
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    flex: 2,
                    child: TextFormField(
                      controller: _amountController,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(
                        labelText: 'Cotisation par membre',
                        hintText: 'Ex. : 50',
                        prefixIcon: const Icon(Icons.payments_outlined),
                        suffixText: currencySymbol(_currency),
                      ),
                      validator: (value) => validateContribution(value, _currency),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 1,
                    child: DropdownButtonFormField<String>(
                      initialValue: _currency,
                      decoration: const InputDecoration(
                        labelText: 'Devise',
                      ),
                      isExpanded: true,
                      items: [
                        for (final code in supportedCurrencies)
                          DropdownMenuItem(
                            value: code,
                            child: Text('$code ${currencySymbol(code)}', semanticsLabel: currencyLabel(code)),
                          ),
                      ],
                      onChanged: (value) {
                        if (value != null) {
                          setState(() {
                            _currency = value;
                          });
                        }
                      },
                    ),
                  ),
                ],
              ),
              
              const SizedBox(height: 16),

              // Fuseau horaire : l'échéance de chaque tour tombe à 18 h, heure locale
              DropdownButtonFormField<String>(
                initialValue: _timezone,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Fuseau horaire du groupe',
                  helperText: 'Échéance de chaque tour à 18 h, heure locale',
                  prefixIcon: Icon(Icons.schedule),
                ),
                items: [
                  for (final zone in tontineTimezones)
                    DropdownMenuItem(value: zone.id, child: Text(zone.label)),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => _timezone = value);
                },
              ),

              const SizedBox(height: 16),

              // Délai de grâce après l'échéance
              DropdownButtonFormField<int>(
                initialValue: _graceDays,
                decoration: const InputDecoration(
                  labelText: 'Délai de grâce',
                  helperText: 'Temps laissé après l\'échéance avant qu\'un paiement soit en retard',
                  helperMaxLines: 2,
                  prefixIcon: Icon(Icons.hourglass_bottom),
                ),
                items: [
                  for (var days = 0; days <= maxGraceDays; days++)
                    DropdownMenuItem(value: days, child: Text(graceDaysLabel(days))),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => _graceDays = value);
                },
              ),

              const SizedBox(height: 24),
              
              // Fréquence
              Text(
                'Fréquence des cotisations',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              _buildFrequencySelector(),
              
              const SizedBox(height: 24),
              
              // Méthode de sélection
              Text(
                'Méthode d\'attribution du pot',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              _buildSelectionMethodSelector(),
              
              const SizedBox(height: 32),
              
              // Bouton de création
              ElevatedButton(
                onPressed: _isLoading ? null : () {
                  if (_formKey.currentState!.validate()) {
                    _showConfirmationDialog();
                  }
                },
                style: ElevatedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                ),
                child: _isLoading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                        ),
                      )
                    : const Text('Créer la tontine'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFrequencySelector() {
    return Row(
      children: [
        Expanded(
          child: _buildFrequencyOption(
            value: 'DAILY',
            label: 'Quotidien',
            icon: Icons.today,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _buildFrequencyOption(
            value: 'WEEKLY',
            label: 'Hebdo',
            icon: Icons.view_week,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _buildFrequencyOption(
            value: 'MONTHLY',
            label: 'Mensuel',
            icon: Icons.calendar_month,
          ),
        ),
      ],
    );
  }

  Widget _buildFrequencyOption({
    required String value,
    required String label,
    required IconData icon,
  }) {
    final isSelected = _frequency == value;
    
    return InkWell(
      onTap: () => setState(() => _frequency = value),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
        decoration: BoxDecoration(
          color: isSelected
              ? Theme.of(context).colorScheme.primary
              : Theme.of(context).colorScheme.surfaceContainer,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isSelected
                ? Theme.of(context).colorScheme.primary
                : Theme.of(context).colorScheme.outlineVariant,
          ),
        ),
        child: Column(
          children: [
            Icon(
              icon,
              color: isSelected ? Theme.of(context).colorScheme.onPrimary : Theme.of(context).colorScheme.onSurfaceVariant,
            ),
            const SizedBox(height: 4),
            Text(
              label,
              style: TextStyle(
                color: isSelected ? Theme.of(context).colorScheme.onPrimary : Theme.of(context).colorScheme.onSurfaceVariant,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSelectionMethodSelector() {
    return Column(
      children: [
        _buildSelectionMethodOption(
          value: 'FIXED',
          title: 'Ordre fixe',
          subtitle: 'Vous définissez l\'ordre de passage des membres',
          icon: Icons.format_list_numbered,
        ),
        const SizedBox(height: 8),
        _buildSelectionMethodOption(
          value: 'RANDOM',
          title: 'Tirage au sort',
          subtitle: 'L\'ordre est déterminé aléatoirement',
          icon: Icons.shuffle,
        ),
      ],
    );
  }

  Widget _buildSelectionMethodOption({
    required String value,
    required String title,
    required String subtitle,
    required IconData icon,
  }) {
    final isSelected = _selectionMethod == value;
    
    return InkWell(
      onTap: () => setState(() => _selectionMethod = value),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: isSelected
              ? Theme.of(context).colorScheme.primaryContainer.withAlpha(128)
              : Theme.of(context).colorScheme.surfaceContainerLow,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isSelected
                ? Theme.of(context).colorScheme.primary
                : Theme.of(context).colorScheme.outlineVariant,
            width: isSelected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Icon(
              icon,
              color: isSelected
                  ? Theme.of(context).colorScheme.primary
                  : Theme.of(context).colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      color: isSelected
                          ? Theme.of(context).colorScheme.primary
                          : Theme.of(context).colorScheme.onSurface,
                    ),
                  ),
                  Text(
                    subtitle,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            if (isSelected)
              Icon(
                Icons.check_circle,
                color: Theme.of(context).colorScheme.primary,
              ),
          ],
        ),
      ),
    );
  }
}
