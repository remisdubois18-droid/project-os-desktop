/**
 * Chantier S2 de l'audit du 18/12/2026, FIC-03 : visionneuse d'un document reçu sans LibreOffice — rendu statique
 * (`react-dom/server`, comme `b1-visionneuse-ecrans.test.ts`). Le refus « document reçu » du moteur est reconnu et remplacé par
 * l'aperçu simple (texte seul), qui dit pourquoi en français clair et propose d'ouvrir dans l'éditeur du poste (mode protégé).
 * Parcours réel (refus du moteur, texte lu) : `tests/integration/s2-fichiers-recus.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = {};

const { ApiError } = await import('../../src/renderer/api/client');
const { receivedRefusal } = await import('../../src/renderer/features/documents/DocumentViewerPanel');
const { ReceivedSimpleView } = await import('../../src/renderer/features/documents/ReceivedSimpleView');
const text = await import('../../src/renderer/components/viewer/viewer-text');

const INTERNAL = /convertisseur|empreinte|fidélité|automation|zone|identifier|\(s\)/i;
const noop = () => undefined;

describe('FIC-03 : aperçu simple d’un document reçu', () => {
  it('seul le refus « document reçu » du moteur bascule sur l’aperçu simple', () => {
    expect(receivedRefusal(new ApiError('UNSUPPORTED', 'refus', { converter: 'absent', family: 'text', received: true }))).toBe(true);
    expect(receivedRefusal(new ApiError('UNSUPPORTED', 'LibreOffice manque', { converter: 'absent', family: 'text' }))).toBe(false);
    expect(receivedRefusal(new ApiError('VALIDATION', 'refus', { received: true }))).toBe(false);
    expect(receivedRefusal(new Error('x'))).toBe(false);
  });

  it('textes en français clair, sans mot interne', () => {
    for (const t of [text.RECEIVED_SIMPLE_TITLE, text.RECEIVED_SIMPLE_WHY, text.RECEIVED_SIMPLE_EMPTY]) expect(t).not.toMatch(INTERNAL);
    expect(text.RECEIVED_SIMPLE_WHY).toMatch(/mode protégé/);
  });

  it('rendu : titre, raison, « Ouvrir dans l’éditeur du poste », aide LibreOffice repliée, aucun bouton bleu', () => {
    const html = renderToStaticMarkup(createElement(ReceivedSimpleView, { documentId: 'd1', versionId: 'v1', onOpenInEditor: noop, onRecheck: noop }));
    expect(html).toContain('data-viewer-received');
    expect(html).toContain(text.RECEIVED_SIMPLE_TITLE);
    expect(html).toContain('Ouvrir dans l’éditeur du poste');
    expect(html).toContain('Vérifier de nouveau');
    expect(html).toMatch(/<details><summary>Installer LibreOffice/);
    expect(html).not.toMatch(/btn-primary|variant-primary/);
  });
});
