/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 3 : moteur de rendu partagé (séance et visionneuse). Fonctions pures (fenêtres de
 * pages, bornes, vignettes, cache) et ouverture / rendu / libération avec `pdfjs-dist` simulé (modèle de `slide-page.test.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeWorker {}
const destroy = vi.fn(async () => undefined);
const destroyWorker = vi.fn();
const cleanup = vi.fn();
const render = vi.fn(() => ({ promise: Promise.resolve() }));
const getViewport = vi.fn(({ scale }: { scale: number }) => ({ width: 960 * scale, height: 540 * scale }));
const getPage = vi.fn(async () => ({ getViewport, render, cleanup }));
let numPages = 6;
let failOpen: Error | null = null;

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  PDFWorker: class {
    port = new FakeWorker();
    destroy = destroyWorker;
  },
  getDocument: () => ({ promise: failOpen ? Promise.reject(failOpen) : Promise.resolve({ numPages, getPage }), destroy }),
}));

import { clampPage, evictExcept, MAX_RENDER_WIDTH, renderWidthFor, slideWindow, thumbWindow, viewerWindow } from '../../src/renderer/components/viewer/deck-window';
import { DeckSession } from '../../src/renderer/components/viewer/deck-session';

describe('fenêtres de pages', () => {
  it('séance : la page courante puis la suivante, inchangé', () => {
    expect(slideWindow(1, 6)).toEqual([1, 2]);
    expect(slideWindow(3, 6)).toEqual([3, 4]);
    expect(slideWindow(6, 6)).toEqual([6]);
    expect(slideWindow(1, 1)).toEqual([1]);
    expect(slideWindow(1, 0)).toEqual([]);
  });
  it('visionneuse : la courante, la suivante, la précédente', () => {
    expect(viewerWindow(1, 6)).toEqual([1, 2]);
    expect(viewerWindow(3, 6)).toEqual([3, 4, 2]);
    expect(viewerWindow(6, 6)).toEqual([6, 5]);
  });
  it('bornes de page', () => {
    expect(clampPage(0, 6)).toBe(1);
    expect(clampPage(-4, 6)).toBe(1);
    expect(clampPage(9, 6)).toBe(6);
    expect(clampPage(3.9, 6)).toBe(3);
    expect(clampPage(Number.NaN, 6)).toBe(1);
    expect(clampPage(5, 0)).toBe(1);
  });
  it('fenêtre des vignettes visibles, avec une marge, dans les bornes', () => {
    expect(thumbWindow(3, 5, 40, 2)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(thumbWindow(1, 2, 3, 2)).toEqual([1, 2, 3]);
    expect(thumbWindow(38, 40, 40, 2).at(0)).toBe(36);
    expect(thumbWindow(38, 40, 40, 2).at(-1)).toBe(40);
  });
  it('largeur de rendu bornée à 1 600 px', () => {
    expect(MAX_RENDER_WIDTH).toBe(1600);
    expect(renderWidthFor(900, 1)).toBe(900);
    expect(renderWidthFor(1200, 2)).toBe(1600);
    expect(renderWidthFor(10, 1)).toBe(320);
    // Page agrandie (D-1408) : le rendu suit, sans dépasser sa propre borne.
    expect(renderWidthFor(900, 1, 1)).toBe(900);
    expect(renderWidthFor(900, 1, 3)).toBe(2700);
    expect(renderWidthFor(1200, 2, 4)).toBe(4800);
  });
  it('éviction du cache : seules les pages voulues restent', () => {
    const cache = new Map<number, string>([[1, 'a'], [2, 'b'], [5, 'c'], [9, 'd']]);
    evictExcept(cache, [2, 5]);
    expect([...cache.keys()]).toEqual([2, 5]);
  });
});

function stubDom() {
  const canvas = { width: 0, height: 0, toDataURL: vi.fn((type: string) => `data:${type};base64,AAAA`) };
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', { createElement: () => canvas });
  return canvas;
}

describe('session d’un document (pdfjs-dist simulé)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    numPages = 6;
    failOpen = null;
  });

  it('ouvre, compte les pages, rend à la largeur demandée et libère à la fermeture', async () => {
    const canvas = stubDom();
    const s = new DeckSession();
    const t = s.begin();
    expect(await s.open(t, new Uint8Array([1, 2]))).toBe(true);
    expect(s.pageCount).toBe(6);
    const url = await s.render(t, 3, 800);
    expect(url).toMatch(/^data:image\/jpeg;base64,/);
    expect([canvas.width, canvas.height]).toEqual([800, 450]);
    expect(getPage).toHaveBeenCalledWith(3);
    s.close();
    await Promise.resolve();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroyWorker).toHaveBeenCalledTimes(1);
    expect(s.pageCount).toBe(0);
  });

  it('garde de génération : une ouverture tardive d’un ancien jeton libère le document et rend false', async () => {
    stubDom();
    const s = new DeckSession();
    const old = s.begin();
    const fresh = s.begin();
    expect(await s.open(old, new Uint8Array([1]))).toBe(false);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(await s.open(fresh, new Uint8Array([1]))).toBe(true);
    // Un rendu demandé avec l’ancien jeton ne rend rien.
    expect(await s.render(old, 1, 400)).toBeNull();
    s.close();
  });

  it('un rendu tardif après fermeture est ignoré', async () => {
    stubDom();
    const s = new DeckSession();
    const t = s.begin();
    await s.open(t, new Uint8Array([1]));
    const pending = s.render(t, 2, 400);
    s.close();
    expect(await pending).toBeNull();
  });

  it('page démesurée : la hauteur du rendu est bornée, une page ordinaire n’est pas touchée', async () => {
    const canvas = stubDom();
    const s = new DeckSession();
    const t = s.begin();
    await s.open(t, new Uint8Array([1]));
    await s.render(t, 1, 800);
    expect([canvas.width, canvas.height]).toEqual([800, 450]);
    getViewport.mockImplementation(({ scale }: { scale: number }) => ({ width: 10 * scale, height: 100_000 * scale }));
    await s.render(t, 2, 1600);
    expect(canvas.width).toBeLessThanOrEqual(1600);
    expect(canvas.height).toBeLessThanOrEqual(6000);
    getViewport.mockImplementation(({ scale }: { scale: number }) => ({ width: 960 * scale, height: 540 * scale }));
    s.close();
  });

  it('PDF sans aucune page : erreur d’ouverture plutôt qu’un panneau figé', async () => {
    stubDom();
    numPages = 0;
    const s = new DeckSession();
    const t = s.begin();
    await expect(s.open(t, new Uint8Array([1]))).rejects.toThrow(/aucune page/i);
    expect(s.pageCount).toBe(0);
  });

  it('ouverture en échec : l’erreur remonte et rien ne reste ouvert', async () => {
    stubDom();
    failOpen = new Error('PDF invalide');
    const s = new DeckSession();
    const t = s.begin();
    await expect(s.open(t, new Uint8Array([1]))).rejects.toThrow('PDF invalide');
    expect(s.pageCount).toBe(0);
    expect(destroy).toHaveBeenCalled();
  });
});
