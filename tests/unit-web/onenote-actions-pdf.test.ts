/**
 * Revue d'écrans V11c, défaut 16 (UC-25) : une version OneNote (`.one`) proposait « Aperçu fidèle (PDF) » et
 * « Exporter en PDF… » actifs ; l'aperçu échouait ensuite en nommant l'identifiant interne de la version
 * (« v1-N-1 Carnet fictif.one »). Les deux actions sont désormais désactivées, avec une explication courte, pour un
 * format que la conversion en PDF ne prend pas en charge ; le refus du service ne cite plus le nom interne du fichier.
 *
 * Rendu par `react-dom/server` (environnement `node`, sans interaction). Le parcours dans l'application assemblée est
 * `docs/revue/captures-v11/scripts/pilote-50-onenote.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { converterFamilyOf } from '../../src/backend/modules/documents/converter';
import { previewPdf, unsupportedPdfFormat } from '../../src/backend/modules/documents/conversions';
import { ExportPdfAction, pdfConversionSupported } from '../../src/renderer/features/documents/ExportPdfAction';

const runner = { run: async () => null, busy: false, error: null, setError: () => undefined } as never;
const render = (fileName: string) => renderToStaticMarkup(createElement(ExportPdfAction, { documentId: 'd1', versionId: 'v1', version: 1, fileName, title: 'Carnet fictif', runner }));
const button = (html: string, attr: string) => html.match(new RegExp(`<button[^>]*${attr}[^>]*>`))?.[0] ?? '';

describe('V11c (16) — actions PDF d’une version selon son format', () => {
  it('version .one : « Aperçu fidèle » et « Exporter en PDF… » sont désactivés et l’explication est écrite', () => {
    const html = render('v1-N-1 Carnet fictif.one');
    expect(button(html, 'data-preview-pdf')).toContain('disabled');
    expect(button(html, 'data-export-pdf')).toContain('disabled');
    expect(html).toContain('OneNote');
    expect(html).toContain('ne se convertit pas en PDF');
    expect(html).not.toContain('v1-N-1');
  });

  it('version .docx : les deux actions restent actives, sans explication', () => {
    const html = render('v1-N-1 Note.docx');
    expect(button(html, 'data-preview-pdf')).not.toContain('disabled');
    expect(button(html, 'data-export-pdf')).not.toContain('disabled');
    expect(html).not.toContain('OneNote');
  });

  it('la liste des formats de l’écran est celle du convertisseur du service', () => {
    for (const ext of ['docx', 'dotx', 'odt', 'fodt', 'doc', 'rtf', 'xlsx', 'ods', 'xlsb', 'pptx', 'odp', 'fodp', 'odg', 'vsdx', 'vsd', 'pub', 'one', 'pdf', 'txt', 'eml', 'mpp', 'xml', 'accdb', 'png', 'pages', 'docx.bak']) {
      const name = `v1-N-1 Fichier.${ext}`;
      expect(pdfConversionSupported(name), name).toBe(converterFamilyOf(name) !== null);
    }
  });
});

describe('V11c (16) — le refus du service ne cite pas l’identifiant interne', () => {
  it('« Aperçu fidèle » d’une version .one : format nommé par son extension, jamais « v1-N-1 »', async () => {
    const d = { versionFile: () => ({ fileName: 'v1-N-1 Carnet fictif.one', path: '/inutile', version: 1 }) } as never;
    const e = await previewPdf(d, {} as never, { documentId: 'd1', versionId: 'v1' }).catch((x: Error) => x);
    expect((e as Error).message).toContain('.one');
    expect((e as Error).message).not.toContain('v1-N-1');
    expect(JSON.stringify((e as { details?: unknown }).details ?? {})).not.toContain('v1-N-1');
  });

  it('même phrase pour l’export en PDF', () => {
    const e = unsupportedPdfFormat('Export en PDF', 'v1-N-1 Carnet fictif.one');
    expect(e.message).toBe('Export en PDF : le format « .one » n’est pas pris en charge par la conversion en PDF.');
  });
});
