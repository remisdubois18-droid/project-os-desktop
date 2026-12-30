/**
 * Lecture du texte d'un PDF (recherche plein texte, audit du 2026-12-11 FUN-09 / US-038) dans un **processus séparé** : un PDF
 * reçu de l'extérieur est une donnée hostile ; s'il plante ou boucle, seul ce processus tombe (délai, mémoire et sortie bornés
 * par l'appelant, `src/backend/util/pdf-text.ts`). Exécuté par `child_process.fork` sous Node dans les essais (source lue telle
 * quelle, types effacés par Node), par `utilityProcess` d'Electron dans l'application (regroupé en `dist/pdf-text-worker.js`).
 * Aucune importation d'`electron`, aucun réseau, aucune écriture : le fichier est lu, son texte est écrit sur la sortie.
 *
 * Entrée : argument 1, chemin du PDF (copie privée de l'appelant). Sortie : une ligne JSON
 * `{"ok":true,"pages":[["ligne", …], …],"cut":false}` ou `{"ok":false,"error":"<code>"}` ; code de sortie 0 ou 2.
 * Argument 2 « xml » (D-1330) : les fichiers « .xml » joints au PDF, `{"ok":true,"files":[{"name":…,"base64":…}]}` ; mêmes bornes que
 * `src/core/documents/pdf-xml-extract.ts`, dont ce processus garde sa propre copie.
 * Lecture bornée : `MAX_PAGES` pages et `MAX_CHARS` signes au plus (`cut` le dit) ; un PDF protégé par mot de passe est refusé
 * (`password`), jamais forcé.
 */
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';

const MAX_PAGES = 2000;
const MAX_CHARS = 5_000_000;
const XML_FILES = 10;
const XML_BYTES = 5 * 1024 * 1024;
const XML_NAME = 200;

interface TextItemLike {
  str?: unknown;
  hasEOL?: unknown;
}

function finish(payload: unknown, code: number): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`, () => {
    process.exitCode = code;
  });
}

async function xmlFiles(doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>): Promise<{ name: string; base64: string }[]> {
  const files: { name: string; base64: string }[] = [];
  let left = XML_BYTES;
  for (const [id, about] of (await doc.getAttachments()) ?? []) {
    const name = about.filename || id;
    if (!/\.xml$/i.test(name) || name.length > XML_NAME) continue;
    const bytes = await doc.getAttachmentContent(id);
    if (!bytes || bytes.length === 0 || bytes.length > left) continue;
    left -= bytes.length;
    files.push({ name, base64: Buffer.from(bytes).toString('base64') });
    if (files.length === XML_FILES) break;
  }
  return files;
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) return finish({ ok: false, error: 'usage' }, 2);
  // Lecture dans ce processus, sans processus de travail de pdf.js (son code est chargé ici même).
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;
  let task: ReturnType<typeof pdfjs.getDocument>;
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    task = pdfjs.getDocument({
      data: new Uint8Array(readFileSync(file)),
      disableFontFace: true,
      useSystemFonts: false,
      useWorkerFetch: false,
      stopAtErrors: false,
      verbosity: 0,
    });
    doc = await task.promise;
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    return finish({ ok: false, error: name === 'PasswordException' ? 'password' : 'unreadable' }, 2);
  }
  if (process.argv[3] === 'xml') {
    const files = await xmlFiles(doc);
    await task.destroy();
    return finish({ ok: true, files }, 0);
  }
  const pages: string[][] = [];
  let chars = 0;
  let cut = doc.numPages > MAX_PAGES;
  const last = Math.min(doc.numPages, MAX_PAGES);
  for (let n = 1; n <= last && !cut; n++) {
    const lines: string[] = [];
    try {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let line = '';
      for (const raw of content.items as TextItemLike[]) {
        if (typeof raw.str === 'string') line += raw.str;
        if (raw.hasEOL === true) {
          lines.push(line);
          line = '';
        }
      }
      if (line !== '') lines.push(line);
      page.cleanup();
    } catch {
      // page illisible : passée, les autres sont gardées
    }
    const kept = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '');
    for (const l of kept) chars += l.length + 1;
    if (chars > MAX_CHARS) cut = true;
    pages.push(kept);
  }
  await task.destroy();
  finish({ ok: true, pages, cut }, 0);
}

main().catch(() => finish({ ok: false, error: 'unreadable' }, 2));
