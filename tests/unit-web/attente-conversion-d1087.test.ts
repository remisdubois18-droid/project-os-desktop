/** D-1087 — une conversion longue dit depuis quand elle dure et quand elle s'arrêtera, sans pourcentage inventé. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConversionWait } from '../../src/renderer/components/viewer/ConversionWait';
import { conversionSaid, elapsedSaid } from '../../src/renderer/components/viewer/viewer-text';
import { pdfEntries } from '../../src/renderer/features/documents/ExportPdfAction';

vi.mock('../../src/renderer/api/client', async (original) => ({ ...(await original<object>()), call: (method: string) => (method === 'documents.previewPdf' ? Promise.reject(new Error('non')) : Promise.resolve({})) }));

describe('attente d’une conversion', () => {
  it('courte : rien de plus qu’avant ; longue : le temps passé, puis la limite', () => {
    expect([0, 7].map(elapsedSaid)).toEqual(['', '']);
    expect([8, 59, 60, 95].map(elapsedSaid)).toEqual(['Depuis 8 s', 'Depuis 59 s', 'Depuis 1 min 00 s', 'Depuis 1 min 35 s']);
    expect(conversionSaid(0)).toContain('quelques secondes');
    expect(conversionSaid(30)).toContain('plus d’une minute');
    expect(conversionSaid(70)).toContain('deux minutes');
    for (let s = 0; s < 130; s++) expect(conversionSaid(s) + elapsedSaid(s)).not.toContain('%');
  });

  it('un fichier montré tel quel n’annonce aucune conversion', () => {
    expect(renderToStaticMarkup(createElement(ConversionWait, { converted: false }))).not.toContain('secondes');
    expect(renderToStaticMarkup(createElement(ConversionWait))).toContain('quelques secondes');
  });

  it('l’attente se retire aussi quand la conversion échoue', async () => {
    const said: (string | null)[] = [];
    const run = async (fn: () => Promise<unknown>) => fn().catch(() => undefined);
    const entries = pdfEntries({ documentId: 'd', versionId: 'v', version: 3, fileName: 'x.pptx', title: 'X', runner: { run, busy: false } as never, onConverting: (w) => said.push(w) });
    entries.find((e) => e.key === 'preview-pdf')!.onSelect!();
    await vi.waitFor(() => expect(said).toEqual(['Mise en pages de la version 3…', null]));
  });
});
