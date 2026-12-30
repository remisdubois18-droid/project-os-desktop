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
import { extractPdfXml } from '../../../core/documents/pdf-xml-extract';
import type { SealedPageBridge } from '../../../core/documents/sealed-readers';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;
const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge
    .take()
    .then((input): Promise<unknown> => {
      // D-1330 : `{ xml }`, un PDF dont on veut les fichiers XML joints ; sinon ses octets seuls, pour son texte.
      const reader = pdfjs as unknown as PdfJsLike;
      return input instanceof Uint8Array ? extractPdfText(reader, input) : extractPdfXml(reader, (input as { xml: Uint8Array }).xml);
    })
    .then(
      (result) => bridge.done(result),
      () => bridge.done({ ok: false, error: 'unreadable' }),
    );
}
