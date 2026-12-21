/**
 * Texte d'un PDF reçu, page par page (recherche plein texte, audit FUN-09) — logique commune aux deux lecteurs :
 * - dans l'application, la page cachée en bac à sable du processus principal (SAP-06, audit du 21/12/2026 :
 *   `src/renderer/components/viewer/pdf-text-page.ts`, servie par `src/main/pdf-text-host.ts`) ;
 * - sous Node (essais, développement sans Electron), le processus séparé `src/backend/pdf-text-worker.ts`, qui garde sa propre
 *   copie de cette lecture (il est lancé depuis sa source sous Node, qui ne résout pas un import relatif sans extension) ; un essai
 *   (`tests/integration/sap06-lecture-pdf.test.ts`) vérifie que les deux rendent le même texte.
 * pdf.js est donné par l'appelant (le noyau n'importe aucune bibliothèque) ; la lecture est bornée (`PDF_TEXT_LIMITS`), un PDF
 * protégé par mot de passe est refusé (`password`), jamais forcé. Le résultat est vérifié par `checkPdfTextResult` du côté qui le
 * reçoit : un lecteur détourné par un PDF piégé ne fait jamais passer autre chose qu'un texte borné.
 */

export const PDF_TEXT_LIMITS = { maxPages: 2000, maxChars: 5_000_000 } as const;

export type PdfTextResult = { ok: true; pages: string[][]; cut: boolean } | { ok: false; error: 'password' | 'unreadable' | 'usage' };

/** Ce que la lecture attend de pdf.js (sous-ensemble de `getDocument`), sans en importer les types. */
export interface PdfJsLike {
  getDocument(params: Record<string, unknown>): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }>; cleanup(): unknown }>;
    }>;
    destroy(): Promise<unknown>;
  };
}

interface TextItemLike {
  str?: unknown;
  hasEOL?: unknown;
}

/** Lit le texte du PDF `data` avec `pdfjs` : lignes de chaque page, espaces resserrés, pages illisibles passées. */
export async function extractPdfText(pdfjs: PdfJsLike, data: Uint8Array): Promise<PdfTextResult> {
  let task: ReturnType<PdfJsLike['getDocument']>;
  let doc: Awaited<ReturnType<PdfJsLike['getDocument']>['promise']>;
  try {
    task = pdfjs.getDocument({
      data,
      disableFontFace: true,
      useSystemFonts: false,
      useWorkerFetch: false,
      stopAtErrors: false,
      verbosity: 0,
    });
    doc = await task.promise;
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    return { ok: false, error: name === 'PasswordException' ? 'password' : 'unreadable' };
  }
  const pages: string[][] = [];
  let chars = 0;
  let cut = doc.numPages > PDF_TEXT_LIMITS.maxPages;
  const last = Math.min(doc.numPages, PDF_TEXT_LIMITS.maxPages);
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
    if (chars > PDF_TEXT_LIMITS.maxChars) cut = true;
    pages.push(kept);
  }
  await task.destroy();
  return { ok: true, pages, cut };
}

/**
 * Vérifie un résultat reçu d'un lecteur (donnée non sûre : le lecteur a traité un fichier hostile) : forme exacte, bornes du
 * nombre de pages et de signes. Rend `null` si le résultat n'est pas acceptable (le PDF est alors traité comme illisible).
 */
export function checkPdfTextResult(value: unknown): PdfTextResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as { ok?: unknown; pages?: unknown; cut?: unknown; error?: unknown };
  if (v.ok === false) return v.error === 'password' || v.error === 'unreadable' || v.error === 'usage' ? { ok: false, error: v.error } : null;
  if (v.ok !== true || !Array.isArray(v.pages) || v.pages.length > PDF_TEXT_LIMITS.maxPages || typeof v.cut !== 'boolean') return null;
  let chars = 0;
  const pages: string[][] = [];
  for (const p of v.pages as unknown[]) {
    if (!Array.isArray(p)) return null;
    const lines: string[] = [];
    for (const l of p as unknown[]) {
      if (typeof l !== 'string') return null;
      chars += l.length + 1;
      // La page coupe au plus une page au-delà de la borne (comme la lecture) : un écart plus grand n'est pas d'un lecteur sain.
      if (chars > PDF_TEXT_LIMITS.maxChars * 2) return null;
      lines.push(l);
    }
    pages.push(lines);
  }
  return { ok: true, pages, cut: v.cut };
}
