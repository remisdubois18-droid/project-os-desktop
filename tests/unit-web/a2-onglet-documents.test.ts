/**
 * A2-METHODES-DOCUMENT, étape 4 : état vide de l'onglet « Documents » — rendu statique (`react-dom/server`) : la phrase qui dit
 * à quoi il sert, les deux gestes, aucun mot interne, aucun « (s) ». Les données (carte, liste) se prouvent à l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { simpleMethod_1_6_0, phasesMethod } = await import('../../src/core/methods/builtin');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { DocumentsTab } = await import('../../src/renderer/features/documents/DocumentsTab');

const INTERNAL = /trait|type d['’]usage|workflow|statut documentaire|rattachement|association|empreinte|convertisseur|Studio|\(s\)/i;
const { EMPTY_LEAD, EMPTY_MORE } = await import('../../src/renderer/features/documents/DocumentsTab');
// Audit du 18/12/2026 (MOT-09) : une phrase visible, le détail replié sous « En savoir plus » (toujours dans la page).
const BODY = `${EMPTY_LEAD} En savoir plus ${EMPTY_MORE}`;

const ctx = (status: string, items: unknown[] = [], definition: unknown = simpleMethod_1_6_0) => ({ project: { id: 'p', status, methodKey: 'builtin.simple' }, method: { definition }, items, openItem: () => undefined, showView: () => undefined }) as never;
const render = (status = 'active', items: unknown[] = [], definition?: unknown) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentsTab, { ctx: ctx(status, items, definition) })));
/** Bouton (balise ouvrante) dont le texte est `label`. */
const buttonOf = (html: string, label: string) => html.match(new RegExp(`<button[^>]*>${label}</button>`))?.[0] ?? '';
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

describe('état vide', () => {
  it('titre conservé (documents.spec.ts le cherche), phrase exacte, les deux gestes', () => {
    expect(EMPTY_LEAD).toBe('Rangez ici les fichiers du projet, ou créez un document rempli avec ses données.');
    expect(EMPTY_MORE).toContain('il faut LibreOffice');
    const html = render();
    expect(html).toContain('Aucun document pour l’instant');
    expect(plain(html)).toContain(BODY.replace(/’/g, '’'));
    expect(html).toContain('Ajouter un document…');
    expect(html).toContain('Créer à partir d’un modèle…');
  });
  it('audit du 18/12/2026 (REG-13, PAR-02) : « Ajouter un document… » est le seul bouton bleu ; les gestes « modèle » sont dans un menu', () => {
    const html = render();
    expect(buttonOf(html, 'Ajouter un document…')).toContain('btn-primary');
    expect(html.match(/btn-primary/g)).toHaveLength(1);
    expect(buttonOf(html, 'Créer à partir d’un modèle…')).toContain('aria-haspopup="menu"');
    // Les trois gestes ne sont plus des boutons pleine largeur de la page : ils s'ouvrent dans le menu.
    expect(html).not.toContain('Générer depuis une liste…');
    expect(html).not.toContain('Créer un livrable…');
  });
  it('aucun mot interne, aucun « (s) »', () => {
    expect(plain(render())).not.toMatch(INTERNAL);
    expect(BODY).not.toMatch(INTERNAL);
  });
  it('projet non actif : ni génération ni ajout', () => {
    const html = render('closed');
    expect(html).not.toContain('Ajouter un document…');
    expect(html).not.toContain('Créer à partir d’un modèle…');
  });
});

describe('livrables du projet rappelés dans Documents (audit du 18/12/2026, TRV-10)', () => {
  const livrable = { id: 'i1', ref: 'L-1', title: 'Cahier des charges', typeKey: 'livrable', deletedAt: null };
  const action = { id: 'i2', ref: 'A-1', title: 'Appeler le fournisseur', typeKey: 'action', deletedAt: null };
  it('un livrable du projet est nommé, avec un lien vers sa fiche, même sans document', () => {
    const html = render('active', [livrable, action], phasesMethod);
    expect(html).toContain('Aucun document pour l’instant');
    expect(html).toContain('Livrables du projet (1)');
    expect(plain(html)).toContain('L-1 Cahier des charges');
    expect(html).toContain('aria-label="L-1 Cahier des charges — ouvrir la fiche"');
    expect(html).not.toContain('Appeler le fournisseur');
    expect(html).toContain('Voir la liste « Livrables »');
  });
  it('sans livrable, rien n’est ajouté', () => {
    expect(render('active', [action], phasesMethod)).not.toContain('Livrables du projet');
  });
});
