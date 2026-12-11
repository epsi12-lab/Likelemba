import 'package:flutter/material.dart';

import '../utils/phone.dart';

/// État d'une saisie de numéro : pays choisi et numéro national.
class PhoneInputController extends ChangeNotifier {
  PhoneInputController({String countryIso = 'CD'}) : _country = phoneCountryByIso(countryIso);

  final TextEditingController national = TextEditingController();
  PhoneCountry _country;

  PhoneCountry get country => _country;

  set country(PhoneCountry value) {
    _country = value;
    notifyListeners();
  }

  /// Numéro à envoyer à l'API.
  String get e164 => composeE164(_country, national.text);

  @override
  void dispose() {
    national.dispose();
    super.dispose();
  }
}

/// Champ téléphone international : sélecteur de pays et numéro national.
class PhoneInput extends StatelessWidget {
  const PhoneInput({super.key, required this.controller, this.label = 'Numéro de téléphone'});

  final PhoneInputController controller;
  final String label;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: controller,
      builder: (context, _) {
        final country = controller.country;
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 116,
              child: DropdownButtonFormField<String>(
                initialValue: country.iso,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Pays'),
                items: [
                  for (final c in supportedPhoneCountries)
                    DropdownMenuItem(
                      value: c.iso,
                      child: Text('${c.flag} +${c.dialCode}', semanticsLabel: '${c.name}, +${c.dialCode}'),
                    ),
                ],
                onChanged: (iso) {
                  if (iso != null) controller.country = phoneCountryByIso(iso);
                },
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: TextFormField(
                controller: controller.national,
                keyboardType: TextInputType.phone,
                autofillHints: const [AutofillHints.telephoneNumberNational],
                decoration: InputDecoration(
                  labelText: label,
                  hintText: country.example,
                  prefixIcon: const Icon(Icons.phone),
                ),
                validator: (value) => validateNationalNumber(country, value),
              ),
            ),
          ],
        );
      },
    );
  }
}
