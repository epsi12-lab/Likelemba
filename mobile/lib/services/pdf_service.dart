import 'package:flutter/services.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../utils/currency.dart';
import '../utils/dates.dart';
import '../utils/statement.dart';

/// Relevé PDF de mes versements, aux couleurs de la marque : en-tête ardoise,
/// totaux par devise, statuts en pastilles, autant de pages que nécessaire.
class PdfService {
  static const _slate = PdfColor.fromInt(0xFF4A524E);
  static const _gold = PdfColor.fromInt(0xFFC9A227);
  static const _goldSoft = PdfColor.fromInt(0xFFF6EBC4);
  static const _onGoldSoft = PdfColor.fromInt(0xFF5C4609);
  static const _ink = PdfColor.fromInt(0xFF1F2420);
  static const _muted = PdfColor.fromInt(0xFF5B625E);
  static const _faded = PdfColor.fromInt(0xFF9AA09C);
  static const _line = PdfColor.fromInt(0xFFE2E4E0);
  static const _paper = PdfColor.fromInt(0xFFF5F5F2);
  static const _onSlate = PdfColor.fromInt(0xFFD6D9D4);

  static const _margin = 40.0;
  static const _bandHeight = 118.0;

  /// Les espaces insécables du format français (« 1 250,00 € ») ne sont pas
  /// tous dans la police : on les remplace par des espaces simples.
  static String _plain(String s) => s.replaceAll(RegExp('[  ]'), ' ');

  static String _money(double amount, String currency) => _plain(formatMoney(amount, currency));

  static String _totals(Map<String, double> map) =>
      map.isEmpty ? '0' : map.entries.map((e) => _money(e.value, e.key)).join('\n');

  static ({String label, PdfColor bg, PdfColor fg}) _status(String status) => switch (status) {
        'VALIDATED' => (label: 'Validé', bg: const PdfColor.fromInt(0xFFD9EDDF), fg: const PdfColor.fromInt(0xFF2E7D4F)),
        'DECLARED' => (label: 'À valider', bg: const PdfColor.fromInt(0xFFDCE8F5), fg: const PdfColor.fromInt(0xFF2F5E8C)),
        'NEEDS_INFO' => (label: 'Précision', bg: const PdfColor.fromInt(0xFFFCE7C8), fg: const PdfColor.fromInt(0xFFA85F00)),
        'DISPUTED' => (label: 'Contesté', bg: const PdfColor.fromInt(0xFFEEE3F5), fg: const PdfColor.fromInt(0xFF7B3FA0)),
        'REFUSED' => (label: 'Refusé', bg: const PdfColor.fromInt(0xFFECEDEA), fg: const PdfColor.fromInt(0xFF6B726E)),
        'MISSING' => (label: 'Non déclaré', bg: const PdfColor.fromInt(0xFFFCE7C8), fg: const PdfColor.fromInt(0xFFA85F00)),
        _ => (label: status, bg: _paper, fg: _muted),
      };

  static Future<pw.Font> _font(String weight) async =>
      pw.Font.ttf(await rootBundle.load('assets/fonts/PlusJakartaSans-$weight.ttf'));

  static Future<void> generateAndPrintHistory({
    required String userName,
    required String phoneNumber,
    required String period,
    required List<StatementLine> lines,
  }) async {
    final regular = await _font('Regular');
    final medium = await _font('Medium');
    final semiBold = await _font('SemiBold');
    final bold = await _font('Bold');
    final logo = pw.SvgImage(
      svg: String.fromCharCodes((await rootBundle.load('assets/images/logo_full_white.svg')).buffer.asUint8List()),
    );
    final summary = StatementSummary.of(lines);
    final now = DateTime.now();
    final edited =
        'Édité le ${formatDayMonthYear(now)} à ${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final countLabel = '${summary.count} versement${summary.count > 1 ? 's' : ''}';

    pw.TextStyle style(pw.Font font, double size, [PdfColor color = _ink]) =>
        pw.TextStyle(font: font, fontSize: size, color: color);

    // Colonnes : date, tontine, montant, statut.
    const widths = [88.0, 212.0, 95.0];

    pw.Widget columnTitles() => pw.Container(
          padding: const pw.EdgeInsets.only(bottom: 6),
          decoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _ink, width: 1))),
          child: pw.Row(children: [
            pw.SizedBox(width: widths[0], child: pw.Text('PAYÉ LE', style: style(semiBold, 8.5, _muted))),
            pw.SizedBox(width: widths[1], child: pw.Text('TONTINE', style: style(semiBold, 8.5, _muted))),
            pw.SizedBox(
              width: widths[2],
              child: pw.Padding(
                padding: const pw.EdgeInsets.only(right: 12),
                child: pw.Text('MONTANT', textAlign: pw.TextAlign.right, style: style(semiBold, 8.5, _muted)),
              ),
            ),
            pw.Padding(
              padding: const pw.EdgeInsets.only(left: 12),
              child: pw.Text('STATUT', style: style(semiBold, 8.5, _muted)),
            ),
          ]),
        );

    pw.Widget card(String title, String value, {bool accent = false}) => pw.Expanded(
          child: pw.Container(
            height: 66,
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(
              color: accent ? _goldSoft : _paper,
              borderRadius: pw.BorderRadius.circular(10),
            ),
            child: pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Text(title, style: style(medium, 9, accent ? _onGoldSoft : _muted)),
                pw.SizedBox(height: 4),
                pw.Text(value, style: style(bold, value.contains('\n') ? 12.5 : 14.5)),
              ],
            ),
          ),
        );

    pw.Widget firstPageHeader() => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.stretch,
          children: [
            pw.SizedBox(
              height: _bandHeight - _margin,
              child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Padding(padding: const pw.EdgeInsets.only(top: 4), child: pw.SizedBox(width: 150, child: logo)),
                  pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.end,
                    children: [
                      pw.Text('Relevé de mes versements', style: style(bold, 20, PdfColors.white)),
                      pw.SizedBox(height: 4),
                      pw.Text('$period · $countLabel', style: style(regular, 11, _onSlate)),
                    ],
                  ),
                ],
              ),
            ),
            pw.SizedBox(height: 28),
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(userName, style: style(semiBold, 13)),
                    if (phoneNumber.isNotEmpty) pw.Text(phoneNumber, style: style(regular, 10, _muted)),
                  ],
                ),
                pw.SizedBox(width: 24),
                pw.Expanded(
                  child: pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.end,
                    children: [
                      pw.Text(edited, style: style(regular, 10, _muted)),
                      if (summary.tontines.isNotEmpty)
                        pw.Text(
                          'Tontines : ${summary.tontines.join(', ')}',
                          textAlign: pw.TextAlign.right,
                          style: style(regular, 10, _muted),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            pw.SizedBox(height: 22),
            pw.Row(children: [
              card('Versé et validé', _totals(summary.validated), accent: true),
              pw.SizedBox(width: 10),
              card('En attente', _totals(summary.pending)),
              pw.SizedBox(width: 10),
              card('Versements', '${summary.count}, dont ${summary.validatedCount} validé${summary.validatedCount > 1 ? 's' : ''}'),
            ]),
            pw.SizedBox(height: 26),
            columnTitles(),
          ],
        );

    pw.Widget nextPageHeader() => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.stretch,
          children: [
            pw.Text('Relevé de mes versements · $userName · $period', style: style(medium, 9, _muted)),
            pw.SizedBox(height: 14),
            columnTitles(),
          ],
        );

    pw.Widget line(StatementLine l) {
      final s = _status(l.status);
      final color = l.refused ? _faded : _ink;
      return pw.Container(
        padding: const pw.EdgeInsets.symmetric(vertical: 8),
        decoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _line, width: 0.6))),
        child: pw.Row(
          crossAxisAlignment: pw.CrossAxisAlignment.center,
          children: [
            pw.SizedBox(
              width: widths[0],
              child: pw.Text(l.paidOn != null ? formatDayMonthYear(l.paidOn!) : '', style: style(regular, 10, color)),
            ),
            pw.SizedBox(
              width: widths[1],
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(l.tontine, style: style(semiBold, 10, color)),
                  pw.Text(l.method, style: style(regular, 8.5, l.refused ? _faded : _muted)),
                ],
              ),
            ),
            pw.SizedBox(
              width: widths[2],
              child: pw.Padding(
                padding: const pw.EdgeInsets.only(right: 12),
                child: pw.Text(
                  _money(l.amount, l.currency),
                  textAlign: pw.TextAlign.right,
                  style: style(semiBold, 10.5, color).copyWith(
                    decoration: l.refused ? pw.TextDecoration.lineThrough : null,
                  ),
                ),
              ),
            ),
            pw.Padding(
              padding: const pw.EdgeInsets.only(left: 10),
              child: pw.Container(
                padding: const pw.EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: pw.BoxDecoration(color: s.bg, borderRadius: pw.BorderRadius.circular(8)),
                child: pw.Text(s.label, style: style(semiBold, 9, s.fg)),
              ),
            ),
          ],
        ),
      );
    }

    final pdf = pw.Document(
      title: 'Relevé de mes versements',
      author: 'Likelemba',
      theme: pw.ThemeData.withFont(base: regular, bold: bold),
    );

    pdf.addPage(
      pw.MultiPage(
        pageTheme: pw.PageTheme(
          pageFormat: PdfPageFormat.a4,
          margin: const pw.EdgeInsets.fromLTRB(_margin, _margin, _margin, 36),
          buildBackground: (context) => context.pageNumber == 1
              ? pw.FullPage(
                  ignoreMargins: true,
                  child: pw.Column(children: [
                    pw.Container(height: _bandHeight, color: _slate),
                    pw.Container(height: 3, color: _gold),
                    pw.Expanded(child: pw.SizedBox()),
                  ]),
                )
              : pw.SizedBox(),
        ),
        header: (context) => context.pageNumber == 1 ? firstPageHeader() : nextPageHeader(),
        footer: (context) => pw.Container(
          margin: const pw.EdgeInsets.only(top: 16),
          padding: const pw.EdgeInsets.only(top: 8),
          decoration: const pw.BoxDecoration(border: pw.Border(top: pw.BorderSide(color: _line, width: 0.6))),
          child: pw.Row(
            mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
            children: [
              pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(
                    'Relevé établi à partir des déclarations enregistrées dans Likelemba, qui ne détient pas les fonds.',
                    style: style(regular, 8, _muted),
                  ),
                  pw.Text('Likelemba · Le registre de confiance de vos tontines', style: style(regular, 8, _muted)),
                ],
              ),
              pw.Text('Page ${context.pageNumber} sur ${context.pagesCount}', style: style(medium, 8.5, _muted)),
            ],
          ),
        ),
        build: (context) => [
          if (lines.isEmpty)
            pw.Padding(
              padding: const pw.EdgeInsets.symmetric(vertical: 24),
              child: pw.Text('Aucun versement sur cette période.', style: style(regular, 11, _muted)),
            ),
          for (final l in lines) line(l),
          if (summary.refusedCount > 0)
            pw.Padding(
              padding: const pw.EdgeInsets.only(top: 12),
              child: pw.Text(
                'Les versements refusés sont barrés et ne comptent pas dans les totaux.',
                style: style(regular, 8.5, _muted),
              ),
            ),
        ],
      ),
    );

    await Printing.layoutPdf(
      onLayout: (PdfPageFormat format) async => pdf.save(),
      name: 'releve_likelemba_${isoDate(now)}.pdf',
    );
  }

  /// Relevé d'une tontine : chaque tour, son bénéficiaire, sa cagnotte et le
  /// versement de chaque membre. Établi à partir des tableaux des tours.
  static Future<void> generateTontineStatement({
    required String tontineName,
    required String details,
    required String statusLabel,
    required String currency,
    required double contribution,
    required int totalRounds,
    required List<TontineStatementRound> rounds,
  }) async {
    final regular = await _font('Regular');
    final medium = await _font('Medium');
    final semiBold = await _font('SemiBold');
    final bold = await _font('Bold');
    final logo = pw.SvgImage(
      svg: String.fromCharCodes((await rootBundle.load('assets/images/logo_full_white.svg')).buffer.asUint8List()),
    );
    final summary = TontineStatementSummary.of(rounds, contribution);
    final grid = TontineGrid.of(rounds, totalRounds);
    final now = DateTime.now();
    final edited =
        'Édité le ${formatDayMonthYear(now)} à ${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';

    pw.TextStyle style(pw.Font font, double size, [PdfColor color = _ink]) =>
        pw.TextStyle(font: font, fontSize: size, color: color);

    // Colonnes : membre, payé le, moyen, statut.
    const widths = [200.0, 95.0, 110.0];

    pw.Widget pill(String label, PdfColor bg, PdfColor fg) => pw.Container(
          padding: const pw.EdgeInsets.symmetric(horizontal: 9, vertical: 3),
          decoration: pw.BoxDecoration(color: bg, borderRadius: pw.BorderRadius.circular(8)),
          child: pw.Text(label, style: style(semiBold, 9, fg)),
        );

    pw.Widget card(String title, String value, {bool accent = false}) => pw.Expanded(
          child: pw.Container(
            height: 66,
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(color: accent ? _goldSoft : _paper, borderRadius: pw.BorderRadius.circular(10)),
            child: pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Text(title, style: style(medium, 9, accent ? _onGoldSoft : _muted)),
                pw.SizedBox(height: 4),
                pw.Text(value, style: style(bold, 14.5)),
              ],
            ),
          ),
        );

    String period(TontineStatementRound r) {
      if (r.start == null) return '';
      if (r.end == null || r.end == r.start) return formatDayMonthYear(r.start!);
      return '${formatDayMonthYear(r.start!)} au ${formatDayMonthYear(r.end!)}';
    }

    pw.Widget roundHeader(TontineStatementRound r) {
      final state = r.closed
          ? pill('Clôturé', const PdfColor.fromInt(0xFFD9EDDF), const PdfColor.fromInt(0xFF2E7D4F))
          : pill('En cours', const PdfColor.fromInt(0xFFDCE8F5), const PdfColor.fromInt(0xFF2F5E8C));
      return pw.Container(
        margin: const pw.EdgeInsets.only(top: 18),
        padding: const pw.EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: pw.BoxDecoration(color: _paper, borderRadius: pw.BorderRadius.circular(10)),
        child: pw.Row(
          crossAxisAlignment: pw.CrossAxisAlignment.center,
          children: [
            pw.Expanded(
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text('Tour ${r.number} sur $totalRounds · ${r.beneficiary} reçoit', style: style(bold, 11.5)),
                  pw.SizedBox(height: 2),
                  pw.Text(
                    '${period(r)} · cagnotte ${_money(r.pot, currency)} · ${r.validated} sur ${r.rows.length} versements validés'
                    '${r.receiptConfirmed ? ' · réception confirmée' : ''}',
                    style: style(regular, 9, _muted),
                  ),
                ],
              ),
            ),
            state,
          ],
        ),
      );
    }

    pw.Widget columnTitles() => pw.Container(
          margin: const pw.EdgeInsets.only(top: 8),
          padding: const pw.EdgeInsets.only(bottom: 5, left: 12),
          decoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _ink, width: 0.8))),
          child: pw.Row(children: [
            pw.SizedBox(width: widths[0], child: pw.Text('MEMBRE', style: style(semiBold, 8, _muted))),
            pw.SizedBox(width: widths[1], child: pw.Text('PAYÉ LE', style: style(semiBold, 8, _muted))),
            pw.SizedBox(width: widths[2], child: pw.Text('MOYEN', style: style(semiBold, 8, _muted))),
            pw.Text('STATUT', style: style(semiBold, 8, _muted)),
          ]),
        );

    pw.Widget row(TontineStatementRow r) {
      final s = _status(r.status);
      return pw.Container(
        padding: const pw.EdgeInsets.only(top: 6, bottom: 6, left: 12),
        decoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _line, width: 0.6))),
        child: pw.Row(
          crossAxisAlignment: pw.CrossAxisAlignment.center,
          children: [
            pw.SizedBox(width: widths[0], child: pw.Text(r.name, style: style(semiBold, 10))),
            pw.SizedBox(
              width: widths[1],
              child: pw.Text(r.paidOn != null ? formatDayMonthYear(r.paidOn!) : '', style: style(regular, 10)),
            ),
            pw.SizedBox(width: widths[2], child: pw.Text(r.method ?? '', style: style(regular, 9.5, _muted))),
            pill(s.label, s.bg, s.fg),
          ],
        ),
      );
    }

    // Synthèse : une case par membre et par tour.
    const green = PdfColor.fromInt(0xFF2E7D4F);
    const greenSoft = PdfColor.fromInt(0xFFD9EDDF);
    const blueSoft = PdfColor.fromInt(0xFFDCE8F5);
    const blue = PdfColor.fromInt(0xFF2F5E8C);
    const orangeSoft = PdfColor.fromInt(0xFFFCE7C8);
    const orange = PdfColor.fromInt(0xFFA85F00);

    ({PdfColor bg, PdfColor fg, String text}) look(GridCell c) => switch (c) {
          GridCell.receives => (bg: _gold, fg: PdfColors.white, text: 'R'),
          GridCell.validated => (bg: greenSoft, fg: green, text: 'V'),
          GridCell.pending => (bg: blueSoft, fg: blue, text: '?'),
          GridCell.missing => (bg: orangeSoft, fg: orange, text: '!'),
          GridCell.none => (bg: PdfColors.white, fg: _faded, text: ''),
        };

    pw.Widget box(GridCell c) {
      final l = look(c);
      return pw.Container(
        height: 15,
        margin: const pw.EdgeInsets.symmetric(horizontal: 1.5, vertical: 2),
        alignment: pw.Alignment.center,
        decoration: pw.BoxDecoration(
          color: l.bg,
          borderRadius: pw.BorderRadius.circular(4),
          border: c == GridCell.none ? pw.Border.all(color: _line, width: 0.6) : null,
        ),
        child: pw.Text(l.text, style: style(bold, 8, l.fg)),
      );
    }

    pw.Widget legendItem(GridCell c, String label) => pw.Row(mainAxisSize: pw.MainAxisSize.min, children: [
          pw.SizedBox(width: 16, child: box(c)),
          pw.SizedBox(width: 4),
          pw.Text(label, style: style(regular, 8.5, _muted)),
          pw.SizedBox(width: 12),
        ]);

    List<pw.Widget> synthesis() => [
          pw.SizedBox(height: 22),
          pw.Text('Vue d’ensemble', style: style(bold, 12)),
          pw.SizedBox(height: 6),
          pw.Wrap(children: [
            legendItem(GridCell.receives, 'reçoit la cagnotte'),
            legendItem(GridCell.validated, 'versement validé'),
            legendItem(GridCell.pending, 'en cours de validation'),
            legendItem(GridCell.missing, 'non déclaré'),
            legendItem(GridCell.none, 'tour à venir'),
          ]),
          pw.SizedBox(height: 8),
          pw.Table(
            columnWidths: {
              0: const pw.FixedColumnWidth(130),
              for (var i = 1; i <= grid.rounds; i++) i: const pw.FlexColumnWidth(),
            },
            border: const pw.TableBorder(horizontalInside: pw.BorderSide(color: _line, width: 0.5)),
            children: [
              pw.TableRow(
                decoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _ink, width: 0.8))),
                children: [
                  pw.Padding(
                    padding: const pw.EdgeInsets.only(bottom: 4),
                    child: pw.Text('MEMBRE · TOUR', style: style(semiBold, 7.5, _muted)),
                  ),
                  for (var i = 1; i <= grid.rounds; i++)
                    pw.Center(child: pw.Text('$i', style: style(semiBold, 8, _muted))),
                ],
              ),
              for (final m in grid.members)
                pw.TableRow(
                  verticalAlignment: pw.TableCellVerticalAlignment.middle,
                  children: [
                    pw.Padding(
                      padding: const pw.EdgeInsets.only(right: 6),
                      child: pw.Text(m.name, maxLines: 1, style: style(medium, 9)),
                    ),
                    for (var i = 1; i <= grid.rounds; i++) box(grid.cell(m.id, i)),
                  ],
                ),
            ],
          ),
          pw.SizedBox(height: 6),
        ];

    pw.Widget firstPageHeader() => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.stretch,
          children: [
            pw.SizedBox(
              height: _bandHeight - _margin,
              child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Padding(padding: const pw.EdgeInsets.only(top: 4), child: pw.SizedBox(width: 150, child: logo)),
                  pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.end,
                    children: [
                      pw.Text('Relevé de la tontine', style: style(bold, 20, PdfColors.white)),
                      pw.SizedBox(height: 4),
                      pw.Text(statusLabel, style: style(regular, 11, _onSlate)),
                    ],
                  ),
                ],
              ),
            ),
            pw.SizedBox(height: 28),
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Expanded(
                  child: pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [
                      pw.Text(tontineName, style: style(semiBold, 13)),
                      pw.Text(_plain(details), style: style(regular, 10, _muted)),
                    ],
                  ),
                ),
                pw.Text(edited, style: style(regular, 10, _muted)),
              ],
            ),
            pw.SizedBox(height: 22),
            pw.Row(children: [
              card('Versé et validé', _money(summary.validatedAmount, currency), accent: true),
              pw.SizedBox(width: 10),
              card('Tours clôturés', '${summary.closedRounds} sur $totalRounds'),
              pw.SizedBox(width: 10),
              card('Reste à verser', summary.toPay == 0 ? 'Rien' : '${summary.toPay} versement${summary.toPay > 1 ? 's' : ''}'),
            ]),
          ],
        );

    final pdf = pw.Document(
      title: 'Relevé de la tontine $tontineName',
      author: 'Likelemba',
      theme: pw.ThemeData.withFont(base: regular, bold: bold),
    );

    pdf.addPage(
      pw.MultiPage(
        pageTheme: pw.PageTheme(
          pageFormat: PdfPageFormat.a4,
          margin: const pw.EdgeInsets.fromLTRB(_margin, _margin, _margin, 36),
          buildBackground: (context) => context.pageNumber == 1
              ? pw.FullPage(
                  ignoreMargins: true,
                  child: pw.Column(children: [
                    pw.Container(height: _bandHeight, color: _slate),
                    pw.Container(height: 3, color: _gold),
                    pw.Expanded(child: pw.SizedBox()),
                  ]),
                )
              : pw.SizedBox(),
        ),
        header: (context) => context.pageNumber == 1
            ? firstPageHeader()
            : pw.Padding(
                padding: const pw.EdgeInsets.only(bottom: 6),
                child: pw.Text('Relevé de la tontine · $tontineName', style: style(medium, 9, _muted)),
              ),
        footer: (context) => pw.Container(
          margin: const pw.EdgeInsets.only(top: 16),
          padding: const pw.EdgeInsets.only(top: 8),
          decoration: const pw.BoxDecoration(border: pw.Border(top: pw.BorderSide(color: _line, width: 0.6))),
          child: pw.Row(
            mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
            children: [
              pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(
                    'Relevé établi à partir des déclarations enregistrées dans Likelemba, qui ne détient pas les fonds.',
                    style: style(regular, 8, _muted),
                  ),
                  pw.Text('Likelemba · Le registre de confiance de vos tontines', style: style(regular, 8, _muted)),
                ],
              ),
              pw.Text('Page ${context.pageNumber} sur ${context.pagesCount}', style: style(medium, 8.5, _muted)),
            ],
          ),
        ),
        build: (context) => [
          if (rounds.isEmpty)
            pw.Padding(
              padding: const pw.EdgeInsets.symmetric(vertical: 24),
              child: pw.Text('Aucun tour pour le moment.', style: style(regular, 11, _muted)),
            ),
          if (rounds.isNotEmpty) ...synthesis(),
          if (rounds.isNotEmpty)
            pw.Padding(
              padding: const pw.EdgeInsets.only(top: 14),
              child: pw.Text('Détail des tours', style: style(bold, 12)),
            ),
          for (final r in rounds) ...[
            roundHeader(r),
            columnTitles(),
            for (final x in r.rows) row(x),
          ],
        ],
      ),
    );

    final slug = tontineName.toLowerCase().replaceAll(RegExp('[^a-z0-9]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
    await Printing.layoutPdf(
      onLayout: (PdfPageFormat format) async => pdf.save(),
      name: 'releve_${slug.isEmpty ? 'tontine' : slug}_${isoDate(now)}.pdf',
    );
  }
}
