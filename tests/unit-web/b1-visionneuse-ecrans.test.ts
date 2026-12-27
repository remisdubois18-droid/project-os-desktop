/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 4 : écrans de la visionneuse — rendu statique (`react-dom/server`, sans DOM, comme
 * `session-console.test.ts`) : états, libellés, noms accessibles, `aria-current`, aucun mot interne, aucun « (s) ».
 * Les clics, vignettes visibles et la conversion réelle se prouvent à l'e2e (`b1-visionneuse.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = {};

const { ViewerFrame } = await import('../../src/renderer/components/viewer/DocumentViewer');
const { ImageView, PageNav, ThumbnailStrip } = await import('../../src/renderer/components/viewer/PageParts');
const { DocumentViewerPanel } = await import('../../src/renderer/features/documents/DocumentViewerPanel');
const text = await import('../../src/renderer/components/viewer/viewer-text');

const INTERNAL = /convertisseur|empreinte|fidélité|pdf\.js|base64|dérivé|\(s\)/i;
const noop = () => undefined;

describe('textes', () => {
  it('titre, note de la version enregistrée, erreurs : français clair', () => {
    expect(text.viewerTitle('rapport', 2)).toBe('Visionneuse — rapport, version 2');
    expect(text.savedVersionNote(3)).toMatch(/^Vous voyez la version 3 enregistrée/);
    expect(text.PDF_PASSWORD).toBe('Ce PDF est protégé par un mot de passe : l’application ne peut pas l’afficher. Ouvrez-le dans votre lecteur de PDF.');
    expect(text.FILE_UNREADABLE).toBe('Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.');
    for (const t of [text.PDF_PASSWORD, text.FILE_UNREADABLE, text.VIEWER_WAIT, text.VIEWER_WAIT_CONVERTED, text.TEXT_PREVIEW_HINT]) expect(t).not.toMatch(INTERNAL);
  });
  it('erreur de pdf.js : mot de passe reconnu par son nom, sinon fichier abîmé', () => {
    expect(text.pdfErrorMessage({ name: 'PasswordException' })).toBe(text.PDF_PASSWORD);
    expect(text.pdfErrorMessage(new Error('Invalid PDF structure'))).toBe(text.FILE_UNREADABLE);
    expect(text.pdfErrorMessage(null)).toBe(text.FILE_UNREADABLE);
  });
  it('présentation reconnue par l’extension ; mot « Diapositive » ou « Page »', () => {
    expect(text.isPresentationName('v1-N-1 comité.pptx.pptx')).toBe(true);
    expect(text.isPresentationName('a.ODP')).toBe(true);
    expect(text.isPresentationName('a.docx')).toBe(false);
    expect(text.pageNoun(true)).toBe('Diapositive');
    expect(text.pageNoun(false)).toBe('Page');
  });
  it('base64 décodé en octets', () => {
    expect([...text.bytesFromBase64('AQID')]).toEqual([1, 2, 3]);
  });
});

describe('cadre', () => {
  it('titre et bouton « Fermer la visionneuse »', () => {
    const html = renderToStaticMarkup(createElement(ViewerFrame, { title: 'Visionneuse — x, version 1', onClose: noop, children: createElement('p', null, 'contenu') }));
    expect(html).toContain('<h3>Visionneuse — x, version 1</h3>');
    expect(html).toMatch(/<button[^>]*data-viewer-close[^>]*>Fermer la visionneuse<\/button>/);
    expect(html).toContain('aria-label="Visionneuse"');
  });
});

describe('barre de pages', () => {
  it('pages : libellés, numéro, « Aller à la page », précédente désactivée au début', () => {
    const html = renderToStaticMarkup(createElement(PageNav, { noun: 'Page', page: 1, count: 6, onPage: noop }));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Page précédente</);
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Page suivante</);
    expect(html).toMatch(/data-viewer-number[^>]*>Page 1 sur 6</);
    expect(html).toContain('Aller à la page');
    expect(html).toMatch(/min="1"[^>]*max="6"|max="6"[^>]*min="1"/);
    expect(html).not.toMatch(INTERNAL);
  });
  it('présentation : « Diapositive … », suivante désactivée à la fin', () => {
    const html = renderToStaticMarkup(createElement(PageNav, { noun: 'Diapositive', page: 6, count: 6, onPage: noop }));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Diapositive suivante</);
    expect(html).toContain('Diapositive précédente');
    expect(html).toContain('Aller à la diapositive');
    expect(html).toMatch(/data-viewer-number[^>]*>Diapositive 6 sur 6</);
  });
});

describe('vignettes', () => {
  const html = renderToStaticMarkup(createElement(ThumbnailStrip, { noun: 'Page', count: 4, current: 3, images: { 3: 'data:image/jpeg;base64,AAAA' }, onSelect: noop }));
  it('une vignette par page, nom accessible, aria-current sur la courante seulement', () => {
    expect(html).toContain('aria-label="Vignettes"');
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`aria-label="Page ${n}"`);
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-label="Page 3" aria-current="true"/);
  });
  it('seule la vignette déjà rendue porte une image', () => {
    expect(html.match(/<img /g)).toHaveLength(1);
  });
});

describe('image', () => {
  it('texte alternatif = nom, « Taille réelle » au départ (ajustée à la fenêtre)', () => {
    const html = renderToStaticMarkup(createElement(ImageView, { src: 'data:image/png;base64,AAAA', alt: 'schéma' }));
    expect(html).toContain('alt="schéma"');
    expect(html).toContain('>Taille réelle<');
    expect(html).toContain('data-fit="true"');
    expect(html).not.toMatch(/<(a|iframe)\b/);
  });
});

describe('panneau d’un document', () => {
  const panel = (fileName: string, savedOnly = false) =>
    renderToStaticMarkup(createElement(DocumentViewerPanel, { documentId: 'd1', versionId: 'v1', version: 2, fileName, title: 'rapport', savedOnly, comments: { projectId: 'p1', typeKey: 'note', deleted: false }, leave: { current: null }, onClose: noop, onOpenInEditor: noop }));
  it('attente : « Préparation de l’aperçu… » ; la durée n’est annoncée que pour un fichier à convertir', () => {
    const pdf = panel('v1-N-1 rapport.pdf.pdf');
    expect(pdf).toContain('Visionneuse — rapport, version 2');
    expect(pdf).toContain('Préparation de l’aperçu…');
    expect(pdf).not.toContain('La première fois');
    const docx = panel('v1-N-1 courrier.docx.docx');
    expect(docx).toContain('Préparation de l’aperçu…');
    expect(docx).toContain('La première fois, cela peut prendre quelques secondes.');
    expect(`${pdf}${docx}`).not.toMatch(INTERNAL);
  });
  it('copie de travail modifiée : la note de la version enregistrée', () => {
    expect(panel('a.pdf', true)).toContain('Vous voyez la version 2 enregistrée');
    expect(panel('a.pdf', false)).not.toContain('Vous voyez la version');
  });
});
