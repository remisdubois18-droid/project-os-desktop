/**
 * Page de reconnaissance du texte d'un scan (D-1084), chargée dans une fenêtre cachée **en bac à sable** par le processus principal
 * (`src/main/scan-text-host.ts`), comme la page qui lit le texte des PDF (`pdf-text-page.ts`) : ni Node, ni réseau, ni fichier de la
 * personne. Le fichier, le moteur Tesseract (WebAssembly), son modèle français et les décodeurs d'images de pdf.js arrivent en octets par
 * le seul pont du préchargement ; le texte repart par le même pont, puis le principal et la partie locale le revérifient.
 * Regroupée à part (`dist/scan-text/reader.js`, `scripts/build.mjs`) : jamais chargée par la fenêtre de l'application.
 */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { createOCREngine, layoutFlags, type OCREngine } from 'tesseract-wasm';
import { SCAN_LIMITS, skewAngle, textOfWords, type ScanPageInput, type ScanResult } from '../../../core/documents/scan-text';
import type { SealedPageBridge } from '../../../core/documents/sealed-readers';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;

/** Côté le plus long de la copie réduite qui sert à mesurer l'inclinaison. */
const SMALL_SIDE = 800;

function blank(width: number, height: number): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('canvas');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, pen };
}

/** Copie tournée de `degrees` vers la gauche, sur fond blanc ; largeur et hauteur échangées pour un quart de tour. */
function turned(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const quarter = Math.abs(degrees) === 90 || Math.abs(degrees) === 270;
  const { canvas, pen } = blank(quarter ? source.height : source.width, quarter ? source.width : source.height);
  pen.translate(canvas.width / 2, canvas.height / 2);
  pen.rotate((-degrees * Math.PI) / 180);
  pen.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function skewOf(source: HTMLCanvasElement): number {
  const scale = Math.min(1, SMALL_SIDE / Math.max(source.width, source.height));
  const { canvas, pen } = blank(source.width * scale, source.height * scale);
  pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const gray = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4]! * 3 + data[i * 4 + 1]! * 6 + data[i * 4 + 2]!) / 10;
  return skewAngle(gray, canvas.width, canvas.height);
}

const pixels = (c: HTMLCanvasElement): ImageData => c.getContext('2d')!.getImageData(0, 0, c.width, c.height);

function textOf(engine: OCREngine, drawn: HTMLCanvasElement): string {
  engine.loadImage(pixels(drawn));
  // Page couchée ou à l'envers : remise debout seulement si le moteur en est sûr.
  const { rotation, confidence } = engine.getOrientation();
  const upright = confidence > 0.9 && rotation !== 0 ? turned(drawn, rotation) : drawn;
  const angle = skewOf(upright);
  const straight = angle === 0 ? upright : turned(upright, angle);
  if (straight !== drawn) engine.loadImage(pixels(straight));
  const words = engine.getTextBoxes('word').map((w) => ({ text: w.text, confidence: w.confidence, endOfLine: (w.flags & layoutFlags.EndOfLine) !== 0 }));
  engine.clearImage();
  return textOfWords(words);
}

async function* imagePages(bytes: Uint8Array): AsyncGenerator<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(new Blob([bytes.slice().buffer]), { imageOrientation: 'from-image' });
  if (bitmap.width * bitmap.height > SCAN_LIMITS.maxPixels) throw new Error('image trop grande');
  const side = Math.max(bitmap.width, bitmap.height);
  // Une petite image est agrandie : le moteur lit mal des lettres de moins de vingt points.
  const scale = side < SCAN_LIMITS.maxSide / 2 ? Math.min(2, SCAN_LIMITS.maxSide / 2 / side) : Math.min(1, SCAN_LIMITS.maxSide / side);
  if (Math.min(bitmap.width, bitmap.height) < SCAN_LIMITS.minSide) return;
  const { canvas, pen } = blank(bitmap.width * scale, bitmap.height * scale);
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  yield canvas;
}

async function* pdfPages(bytes: Uint8Array, decoders: Record<string, Uint8Array>): AsyncGenerator<HTMLCanvasElement | null> {
  class Decoders {
    async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
      const found = Object.prototype.hasOwnProperty.call(decoders, filename) ? decoders[filename] : undefined;
      if (!found) throw new Error(`absent : ${filename}`);
      return found.slice();
    }
  }
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, BinaryDataFactory: Decoders, maxImageSize: SCAN_LIMITS.maxPixels, verbosity: 0 });
  try {
    const doc = await task.promise;
    for (let n = 1; n <= doc.numPages; n++) {
      try {
        const page = await doc.getPage(n);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(SCAN_LIMITS.pdfDpi / 72, SCAN_LIMITS.maxSide / Math.max(size.width, size.height)) });
        const { canvas } = blank(viewport.width, viewport.height);
        // « print » : le rendu d'affichage attend une image à l'écran, et cette fenêtre est cachée.
        await page.render({ canvas, viewport, intent: 'print' }).promise;
        page.cleanup();
        yield canvas;
      } catch {
        yield null; // page illisible : passée, les autres sont lues
      }
    }
  } finally {
    await task.destroy();
  }
}

async function read(input: ScanPageInput): Promise<ScanResult> {
  const until = performance.now() + SCAN_LIMITS.budgetMs;
  const engine = await createOCREngine({ wasmBinary: input.engine });
  engine.loadModel(input.model);
  const pages: string[] = [];
  let chars = 0;
  for await (const drawn of input.kind === 'pdf' ? pdfPages(input.bytes, input.decoders) : imagePages(input.bytes)) {
    if (pages.length >= SCAN_LIMITS.maxPages || performance.now() > until) return { ok: true, pages, cut: true };
    const text = drawn ? textOf(engine, drawn) : '';
    chars += text.length;
    if (chars > SCAN_LIMITS.maxChars) return { ok: true, pages, cut: true };
    pages.push(text);
  }
  return { ok: true, pages, cut: false };
}

const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge
    .take()
    .then((input) => read(input as ScanPageInput))
    .then(
      (result) => bridge.done(result),
      () => bridge.done({ ok: false, error: 'unreadable' } satisfies ScanResult),
    );
}
