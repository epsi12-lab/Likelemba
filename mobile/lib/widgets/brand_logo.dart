import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Logo Likelemba complet (points et nom), adapté au mode clair ou sombre.
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.width = 220});

  final double width;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return SvgPicture.asset(
      dark ? 'assets/images/logo_full_white.svg' : 'assets/images/logo_full.svg',
      width: width,
      semanticsLabel: 'Likelemba',
    );
  }
}
