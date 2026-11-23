/**
 * BAO-16, relance 7, demande D3 de BAO-8 — boîte « Exporter… » commune (`ScreenExportDialog`) : un détail par format,
 * facultatif, passé par l'appelant (`formatDetails`). Sans lui, la boîte dit les détails communs (tableau de bord,
 * portefeuille inchangés) ; avec lui (export du budget en cellules typées, CH-160), le détail donné remplace celui du format.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ScreenExportDialog, SCREEN_EXPORT_FORMATS_LABELS } from '../../src/renderer/components/print/ScreenExportDialog';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));

const render = (formatDetails?: Partial<Record<'pdf' | 'xlsx', string>>) =>
  renderToStaticMarkup(
    createElement(ScreenExportDialog, {
      title: 'Exporter le budget',
      intro: 'Le budget du projet.',
      fileStem: 'Budget',
      testId: 'budget',
      onExport: async () => ({ path: '', format: 'pdf', truncated: 0 }) as never,
      onClose: () => undefined,
      ...(formatDetails ? { formatDetails } : {}),
    }),
  );

describe('ScreenExportDialog — détail du format donné par l’appelant', () => {
  it('sans `formatDetails` : détails communs des deux formats', () => {
    const html = render();
    expect(html).toContain(`— ${SCREEN_EXPORT_FORMATS_LABELS.pdf.detail}`);
    expect(html).toContain('— classeur d’une feuille, valeurs en texte');
  });
  it('avec un détail pour `xlsx` seul : il remplace « valeurs en texte », le PDF garde le sien', () => {
    const html = render({ xlsx: 'classeur d’une feuille, montants en nombres au format de la devise' });
    expect(html).toContain('— classeur d’une feuille, montants en nombres au format de la devise');
    expect(html).not.toContain('valeurs en texte');
    expect(html).toContain(`— ${SCREEN_EXPORT_FORMATS_LABELS.pdf.detail}`);
  });
  it('avec un détail pour `pdf` seul : le classeur garde le sien', () => {
    const html = render({ pdf: 'document A4 paysage' });
    expect(html).toContain('— document A4 paysage');
    expect(html).not.toContain(SCREEN_EXPORT_FORMATS_LABELS.pdf.detail);
    expect(html).toContain('valeurs en texte');
  });
});
