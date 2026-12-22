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
const BODY =
  'Ici, vous rangez les fichiers du projet (PDF, images, Word, Excel, PowerPoint) et vous préparez des documents remplis avec les données du projet. Chaque nouvelle version est gardée. « Voir » affiche tout de suite un PDF ou une image. Un fichier Word, Excel ou PowerPoint s’affiche si ce logiciel, ou LibreOffice, est installé sur votre poste. Sinon, ouvrez-le dans l’éditeur de votre poste.';

const ctx = (status: string) => ({ project: { id: 'p', status, methodKey: 'builtin.simple' }, method: { definition: simpleMethod_1_6_0 } }) as never;
const render = (status = 'active') => renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentsTab, { ctx: ctx(status) })));
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

describe('état vide', () => {
  it('titre conservé (documents.spec.ts le cherche), phrase exacte, les deux gestes', () => {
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
