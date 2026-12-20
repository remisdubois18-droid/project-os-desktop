/**
 * A2-METHODES-DOCUMENT, étape 4 : état vide de l'onglet « Documents » — rendu statique (`react-dom/server`) : la phrase qui dit
 * à quoi il sert, les deux gestes, aucun mot interne, aucun « (s) ». Les données (carte, liste) se prouvent à l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { simpleMethod_1_6_0 } = await import('../../src/core/methods/builtin');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { DocumentsTab } = await import('../../src/renderer/features/documents/DocumentsTab');

const INTERNAL = /trait|type d['’]usage|workflow|statut documentaire|rattachement|association|empreinte|convertisseur|Studio|\(s\)/i;
const { EMPTY_LEAD, EMPTY_MORE } = await import('../../src/renderer/features/documents/DocumentsTab');
// Audit du 18/12/2026 (MOT-09) : une phrase visible, le détail replié sous « En savoir plus » (toujours dans la page).
const BODY = `${EMPTY_LEAD} En savoir plus ${EMPTY_MORE}`;

const ctx = (status: string) => ({ project: { id: 'p', status, methodKey: 'builtin.simple' }, method: { definition: simpleMethod_1_6_0 } }) as never;
const render = (status = 'active') => renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentsTab, { ctx: ctx(status) })));
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

describe('état vide', () => {
  it('titre conservé (documents.spec.ts le cherche), phrase exacte, les deux gestes', () => {
    expect(EMPTY_LEAD).toBe('Rangez ici les fichiers du projet, ou créez un document rempli avec ses données.');
    expect(EMPTY_MORE).toContain('il faut LibreOffice');
    const html = render();
    expect(html).toContain('Aucun document pour l’instant');
    expect(plain(html)).toContain(BODY.replace(/’/g, '’'));
    expect(html).toContain('Générer un document');
    expect(html).toContain('Ajouter un document…');
  });
  it('aucun mot interne, aucun « (s) »', () => {
    expect(plain(render())).not.toMatch(INTERNAL);
    expect(BODY).not.toMatch(INTERNAL);
  });
  it('projet non actif : ni génération ni ajout', () => {
    const html = render('closed');
    expect(html).not.toContain('Ajouter un document…');
    expect(html).not.toContain('Générer un document');
  });
});
