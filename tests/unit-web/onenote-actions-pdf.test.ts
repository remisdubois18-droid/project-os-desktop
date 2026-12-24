/**
 * Revue d'écrans V11c, défaut 19 (UC-25) : une version OneNote (`.one`) proposait « Aperçu fidèle (PDF) » et
 * « Exporter en PDF… » actifs ; l'aperçu échouait ensuite en nommant l'identifiant interne de la version
 * (« v1-N-1 Carnet fictif.one »). Les deux actions sont désormais désactivées, avec une explication courte, pour un
 * format que la conversion en PDF ne prend pas en charge.
 *
 * Rendu par `react-dom/server` (environnement `node`, sans interaction). Ce fichier ne dépend d'aucun module du service
 * (le projet de types de l'interface n'a pas les types de Node) : le refus du service et la parité de la liste des formats
 * avec le convertisseur sont dans `tests/unit/onenote-conversion-refus.test.ts`. Le parcours dans l'application assemblée est
 * `docs/revue/captures-v11/scripts/pilote-50-onenote.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuButton } from '../../src/renderer/components/Menu';
import { pdfEntries } from '../../src/renderer/features/documents/ExportPdfAction';

const runner = { run: async () => null, busy: false, error: null, setError: () => undefined } as never;
const render = (fileName: string) =>
  renderToStaticMarkup(createElement(MenuButton, { label: 'Gestes', defaultOpen: true, entries: pdfEntries({ documentId: 'd1', versionId: 'v1', version: 1, fileName, title: 'Carnet fictif', runner }) }));
const button = (html: string, attr: string) => html.match(new RegExp(`<button[^>]*${attr}[^>]*>`))?.[0] ?? '';

describe('V11c (16) — actions PDF d’une version selon son format', () => {
  it('version .one : « Aperçu fidèle » et « Exporter en PDF… » sont désactivés et l’explication est écrite', () => {
    const html = render('v1-N-1 Carnet fictif.one');
    expect(button(html, 'data-testid="document-preview-pdf"')).toContain('aria-disabled="true"');
    expect(button(html, 'data-testid="document-export-pdf"')).toContain('aria-disabled="true"');
    expect(html).toContain('OneNote');
    expect(html).toContain('ne se convertit pas en PDF');
    // La raison est écrite une seule fois, et lue avec chacune des deux actions.
    expect(html.match(/ne se convertit pas en PDF/g)).toHaveLength(1);
    const why = /<span id="([^"]+)"/.exec(html)![1]!;
    expect(html.split(`aria-describedby="${why}"`)).toHaveLength(3);
    expect(html).not.toContain('v1-N-1');
  });

  it('version .docx : les deux actions restent actives, sans explication', () => {
    const html = render('v1-N-1 Note.docx');
    expect(button(html, 'data-testid="document-preview-pdf"')).toMatch(/^<button(?!.*disabled)/);
    expect(button(html, 'data-testid="document-export-pdf"')).toMatch(/^<button(?!.*disabled)/);
    expect(html).not.toContain('OneNote');
  });
});
