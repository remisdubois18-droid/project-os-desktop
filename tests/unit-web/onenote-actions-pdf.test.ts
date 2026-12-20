/**
 * Revue d'écrans V11c, défaut 19 (UC-25) : une version OneNote (`.one`) proposait « Aperçu fidèle (PDF) » et
 * « Exporter en PDF… » actifs ; l'aperçu échouait ensuite en nommant l'identifiant interne de la version
 * (« v1-N-1 Carnet fictif.one »). Elles furent d'abord désactivées avec une explication ; depuis l'audit du 18/12/2026
 * (PAR-11), elles ne sont plus montrées du tout pour un format que la conversion en PDF ne prend pas en charge (un PDF déposé
 * affichait « Ce format n'est pas pris en charge par la conversion en PDF »).
 *
 * Rendu par `react-dom/server` (environnement `node`, sans interaction). Ce fichier ne dépend d'aucun module du service
 * (le projet de types de l'interface n'a pas les types de Node) : le refus du service et la parité de la liste des formats
 * avec le convertisseur sont dans `tests/unit/onenote-conversion-refus.test.ts`. Le parcours dans l'application assemblée est
 * `docs/revue/captures-v11/scripts/pilote-50-onenote.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExportPdfAction } from '../../src/renderer/features/documents/ExportPdfAction';

const runner = { run: async () => null, busy: false, error: null, setError: () => undefined } as never;
const render = (fileName: string) => renderToStaticMarkup(createElement(ExportPdfAction, { documentId: 'd1', versionId: 'v1', version: 1, fileName, title: 'Carnet fictif', runner }));
const button = (html: string, attr: string) => html.match(new RegExp(`<button[^>]*${attr}[^>]*>`))?.[0] ?? '';

describe('V11c (16) — actions PDF d’une version selon son format', () => {
  it.each(['v1-N-1 Carnet fictif.one', 'v1-N-1 Plan des bureaux.pdf', 'v1-N-1 Photo.png'])('version %s : aucun bouton PDF ni phrase de refus (PAR-11)', (fileName) => {
    const html = render(fileName);
    expect(button(html, 'data-preview-pdf')).toBe('');
    expect(button(html, 'data-export-pdf')).toBe('');
    expect(html).not.toContain('pas pris en charge');
    expect(html).not.toContain('v1-N-1');
  });

  it('version .docx : les deux actions restent actives, sans explication', () => {
    const html = render('v1-N-1 Note.docx');
    expect(button(html, 'data-preview-pdf')).not.toContain('disabled');
    expect(button(html, 'data-export-pdf')).not.toContain('disabled');
    expect(html).not.toContain('OneNote');
  });
});
