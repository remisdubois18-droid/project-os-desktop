/**
 * Rendu des diapositives (SCR-E5a essai, SCR-E5c production, décision D-42) : rend UNE page d'un PDF en image fixe (canvas → JPEG en `data:`),
 * sous la politique de contenu actuelle (`index.html` : ni `worker-src` ni `blob:`). Rien n'est enregistré.
 * Le fil de travail de pdf.js est tenté d'abord ; s'il ne démarre pas, pdf.js bascule seul sur le fil principal
 * (« sans worker »). `mode` dit lequel a servi.
 */
import { useEffect, useState } from 'react';
import { GlobalWorkerOptions, PDFWorker, getDocument } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/** Hauteur maximale d'une page rendue, en pixels (une diapositive 16:9 à 1 600 px de large en fait 900). */
const MAX_RENDER_HEIGHT = 6000;

export interface RenderedSlide {
  dataUrl: string;
  width: number;
  height: number;
  /** Durée du rendu de la page (ouverture du document comprise), en millisecondes. */
  ms: number;
  mode: 'worker' | 'fil-principal';
}

/** Présentation ouverte : le document PDF reste ouvert, **une page à la fois** est rendue (jamais tout le document). */
export interface SlideDeck {
  pageCount: number;
  /** Rend la page `pageNumber` (à partir de 1) à `width` pixels de large, en JPEG. */
  render(pageNumber: number, width?: number): Promise<RenderedSlide>;
  destroy(): Promise<void>;
}

/** Ouvre un PDF (octets copiés : pdf.js détache le tampon qu'on lui donne). */
export async function openSlideDeck(pdf: Uint8Array): Promise<SlideDeck> {
  GlobalWorkerOptions.workerSrc = workerUrl;
  const worker = new PDFWorker();
  const task = getDocument({ data: pdf.slice(), worker });
  const destroy = async () => {
    await task.destroy();
    worker.destroy();
  };
  try {
    const doc = await task.promise;
    if (doc.numPages < 1) throw new Error('Le PDF ne contient aucune page.');
    const mode = worker.port instanceof Worker ? 'worker' : 'fil-principal';
    return {
      pageCount: doc.numPages,
      destroy,
      async render(pageNumber, width = 1280) {
        const t0 = performance.now();
        const page = await doc.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        // Hauteur bornée : une page aux proportions démesurées ne fait pas allouer un canevas gigantesque.
        const viewport = page.getViewport({ scale: Math.min(width / base.width, MAX_RENDER_HEIGHT / base.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport, background: '#ffffff' }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        page.cleanup();
        return { dataUrl, width: canvas.width, height: canvas.height, ms: Math.round(performance.now() - t0), mode };
      },
    };
  } catch (e) {
    await destroy();
    throw e;
  }
}

/** Rend la page `pageNumber` (à partir de 1) à `width` pixels de large, en JPEG (ouvre et referme le document). */
export async function renderSlide(pdf: Uint8Array, pageNumber = 1, width = 1280): Promise<RenderedSlide> {
  const t0 = performance.now();
  const deck = await openSlideDeck(pdf);
  try {
    const r = await deck.render(pageNumber, width);
    return { ...r, ms: Math.round(performance.now() - t0) };
  } finally {
    await deck.destroy();
  }
}

export function SlidePage({ pdf, pageNumber = 1 }: { pdf: Uint8Array; pageNumber?: number }) {
  const [slide, setSlide] = useState<RenderedSlide | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setSlide(null);
    setError(null);
    renderSlide(pdf, pageNumber).then(
      (next) => live && setSlide(next),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [pdf, pageNumber]);
  if (error) return <p role="alert">La diapositive n’a pas pu être affichée : {error}</p>;
  if (!slide) return <p>Rendu de la diapositive…</p>;
  return <img src={slide.dataUrl} width={slide.width} height={slide.height} alt={`Diapositive ${pageNumber}`} data-mode={slide.mode} data-ms={slide.ms} />;
}
