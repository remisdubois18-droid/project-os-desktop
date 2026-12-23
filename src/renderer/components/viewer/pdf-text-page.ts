/**
 * Page de lecture du texte d'un PDF reçu (SAP-06, audit du 21/12/2026), chargée dans une fenêtre cachée **en bac à sable** par
 * le processus principal (`src/main/pdf-text-host.ts`) : aucune intégration de Node, isolement du contexte, session en mémoire
 * sans réseau, aucun fichier de la personne. Les octets du PDF arrivent par message (jamais un chemin) par le seul pont du
 * préchargement (`src/preload/preload-sealed-page.ts`) ; le texte repart par le même pont, puis il est revérifié par le principal.
 * pdf.js (version « legacy », la même que le lecteur sous Node) tourne dans cette page, sans processus de travail.
 * Regroupée à part (`dist/pdf-text-reader/reader.js`, `scripts/build.mjs`) : jamais chargée par la fenêtre de l'application.
 */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { extractPdfText, type PdfJsLike } from '../../../core/documents/pdf-text-extract';
import type { SealedPageBridge } from '../../../core/documents/sealed-readers';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;
const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge
    .take()
    .then((bytes) => extractPdfText(pdfjs as unknown as PdfJsLike, bytes as Uint8Array))
    .then(
      (result) => bridge.done(result),
      () => bridge.done({ ok: false, error: 'unreadable' }),
    );
}
