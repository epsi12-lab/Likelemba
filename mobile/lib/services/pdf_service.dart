import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

class PdfService {
  static String _plain(String s) => s.replaceAll(RegExp('[\u00a0\u202f]'), ' ');

  static Future<void> generateAndPrintHistory(
    String userName,
    String phoneNumber,
    List<Map<String, String>> rows,
  ) async {
    final pdf = pw.Document();

    // Chargement du logo
    final logoData = await rootBundle.load('assets/images/logo_full.svg');
    final logoSvg = logoData.buffer.asUint8List();
    final logoImage = pw.SvgImage(svg: String.fromCharCodes(logoSvg));

    pdf.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        build: (pw.Context context) {
          return pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Container(
                    width: 220,
                    height: 80,
                    child: logoImage,
                  ),
                  pw.Text(
                    DateFormat('dd/MM/yyyy HH:mm').format(DateTime.now()),
                    style: const pw.TextStyle(color: PdfColors.grey700),
                  ),
                ],
              ),
              pw.SizedBox(height: 20),
              pw.Divider(color: PdfColors.black, thickness: 1.5),
              pw.SizedBox(height: 5),
              pw.Center(
                child: pw.Text(
                  'RELEVÉ DE MES VERSEMENTS',
                  style: pw.TextStyle(
                    fontSize: 20,
                    fontWeight: pw.FontWeight.bold,
                    color: PdfColors.black,
                  ),
                ),
              ),
              pw.SizedBox(height: 5),
              pw.Divider(color: PdfColors.black, thickness: 1.5),
              pw.SizedBox(height: 20),
              pw.Text('Membre : $userName', style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold)),
              if (phoneNumber.isNotEmpty) pw.Text('Numéro : $phoneNumber', style: const pw.TextStyle(fontSize: 11)),
              pw.SizedBox(height: 30),
              pw.TableHelper.fromTextArray(
                context: context,
                headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, color: PdfColors.white),
                headerDecoration: const pw.BoxDecoration(color: PdfColor.fromInt(0xFF4A524E)),
                cellHeight: 30,
                cellAlignments: {
                  0: pw.Alignment.centerLeft,
                  1: pw.Alignment.centerLeft,
                  2: pw.Alignment.centerRight,
                  3: pw.Alignment.center,
                },
                headers: ['Payé le', 'Tontine', 'Montant', 'Statut'],
                // Les espaces insécables du format français ne sont pas dans
                // la police PDF par défaut : on les remplace par des espaces.
                data: rows
                    .map((r) => [r['date']!, r['title']!, _plain(r['amount']!), r['status']!])
                    .toList(),
              ),
              pw.SizedBox(height: 40),
              pw.Divider(),
              pw.SizedBox(height: 10),
              pw.Center(
                child: pw.Text(
                  'Merci d\'utiliser Likelemba.',
                  style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey600),
                ),
              ),
              pw.SizedBox(height: 5),
              pw.Center(
                child: pw.Text(
                  'La confiance au coeur de vos tontines',
                  style: pw.TextStyle(
                    fontSize: 10,
                    fontStyle: pw.FontStyle.italic,
                    color: PdfColors.black,
                  ),
                ),
              ),
              pw.SizedBox(height: 10),
              pw.Center(
                child: pw.Text(
                  'Relevé établi à partir des déclarations enregistrées dans Likelemba, qui ne détient pas les fonds.',
                  style: const pw.TextStyle(fontSize: 8, color: PdfColors.grey400),
                ),
              ),
            ],
          );
        },
      ),
    );

    await Printing.layoutPdf(
      onLayout: (PdfPageFormat format) async => pdf.save(),
      name: 'releve_likelemba_${DateTime.now().millisecondsSinceEpoch}.pdf',
    );
  }
}
