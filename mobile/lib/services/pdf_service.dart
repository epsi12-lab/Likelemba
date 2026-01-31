import 'dart:typed_data';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

class PdfService {
  static Future<void> generateAndPrintHistory(
    String userName,
    String phoneNumber,
    List<Map<String, dynamic>> transactions,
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
                  'RELEVÉ DE COMPTE',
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
              pw.Text('Client : $userName', style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold)),
              pw.Text('Numéro : $phoneNumber', style: const pw.TextStyle(fontSize: 11)),
              pw.SizedBox(height: 30),
              pw.TableHelper.fromTextArray(
                context: context,
                headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, color: PdfColors.white),
                headerDecoration: const pw.BoxDecoration(color: PdfColors.green800),
                cellHeight: 30,
                cellAlignments: {
                  0: pw.Alignment.centerLeft,
                  1: pw.Alignment.centerLeft,
                  2: pw.Alignment.centerRight,
                  3: pw.Alignment.center,
                },
                headers: ['Date', 'Description', 'Montant', 'Status'],
                data: transactions.map((tx) {
                  final amount = tx['amount'] as double;
                  final currency = tx['currency'] as String? ?? 'USD';
                  final currencySymbol = currency == 'CDF' ? ' CDF' : '\$';
                  return [
                    tx['date'] as String,
                    tx['title'] as String,
                    '${amount > 0 ? "+" : ""}${amount.toStringAsFixed(2)}$currencySymbol',
                    tx['status'] as String,
                  ];
                }).toList(),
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
                  'Ceci est un document officiel généré par Likelemba.',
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

  static Future<void> generateAndPrintReceipt({
    required String userName,
    required String phoneNumber,
    required String transactionId,
    required double amount,
    required String currency,
    required String type,
    required String date,
    required String description,
  }) async {
    final pdf = pw.Document();
    final currencySymbol = currency == 'CDF' ? ' CDF' : '\$';

    // Chargement du logo
    final logoData = await rootBundle.load('assets/images/logo_full.svg');
    final logoSvg = logoData.buffer.asUint8List();
    final logoImage = pw.SvgImage(svg: String.fromCharCodes(logoSvg));

    pdf.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a5, // Plus petit pour un reçu
        build: (pw.Context context) {
          return pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Container(width: 120, height: 40, child: logoImage),
                  pw.Text(date, style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
                ],
              ),
              pw.SizedBox(height: 10),
              pw.Divider(),
              pw.Center(
                child: pw.Text(
                  'REÇU DE TRANSACTION',
                  style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold),
                ),
              ),
              pw.Divider(),
              pw.SizedBox(height: 15),
              _buildReceiptRow('Réf. Likelemba', transactionId),
              _buildReceiptRow('Type', type),
              _buildReceiptRow('Client', userName),
              _buildReceiptRow('Numéro', phoneNumber),
              _buildReceiptRow('Description', description),
              pw.SizedBox(height: 15),
              pw.Container(
                padding: const pw.EdgeInsets.all(10),
                decoration: const pw.BoxDecoration(color: PdfColors.grey100),
                child: pw.Row(
                  mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                  children: [
                    pw.Text('MONTANT TOTAL', style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
                    pw.Text('$amount $currencySymbol', style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 14)),
                  ],
                ),
              ),
              pw.Spacer(),
              pw.Center(
                child: pw.Text(
                  'Likelemba - La confiance au coeur de vos tontines',
                  style: const pw.TextStyle(fontSize: 8, fontStyle: pw.FontStyle.italic),
                ),
              ),
              pw.SizedBox(height: 5),
            ],
          );
        },
      ),
    );

    await Printing.layoutPdf(
      onLayout: (PdfPageFormat format) async => pdf.save(),
      name: 'recu_likelemba_$transactionId.pdf',
    );
  }

  static pw.Widget _buildReceiptRow(String label, String value) {
    return pw.Padding(
      padding: const pw.EdgeInsets.symmetric(vertical: 4),
      child: pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text('$label :', style: pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
          pw.Text(value, style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold)),
        ],
      ),
    );
  }
}
