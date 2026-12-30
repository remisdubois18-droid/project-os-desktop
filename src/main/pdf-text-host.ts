/**
 * Lecture du texte des PDF reçus (SAP-06, audit du 21/12/2026) dans une page **en bac à sable** du processus principal
 * (`sealed-page.ts` : fenêtre cachée, sans réseau ni fichiers, délai de 60 s, mémoire plafonnée). Les **octets** du PDF sont
 * passés à la page, jamais un chemin ; le résultat est **revérifié** ici (`checkPdfTextResult` : forme et bornes). Un échec rend
 * « illisible » : le document est gardé sans texte cherchable.
 */
import { checkPdfTextResult, type PdfTextResult } from '../core/documents/pdf-text-extract';
import { checkPdfXmlResult, type PdfXmlResult } from '../core/documents/pdf-xml-extract';
import { SealedPage, type SealedPageLimits } from './sealed-page';

/** Délai maximal d'une lecture (même délai que le lecteur sous Node). */
export const PDF_TEXT_READ_TIMEOUT_MS = 60_000;
/** Taille maximale d'un PDF lu (même capacité que le lecteur sous Node, `PDF_TEXT_MAX_BYTES`). */
export const PDF_TEXT_READ_MAX_BYTES = 50 * 1024 * 1024;
/** Plafond de mémoire du processus de rendu de la page (Chromium et pdf.js compris). */
export const PDF_TEXT_PAGE_MAX_MEMORY_BYTES = 1024 * 1024 * 1024;

const UNREADABLE: PdfTextResult = { ok: false, error: 'unreadable' };

const page = new SealedPage({
  label: 'lecture des PDF',
  scheme: 'pos-pdf-text',
  partition: 'pos-lecture-pdf-isolee',
  script: ['pdf-text-reader', 'reader.js'],
  timeoutMs: PDF_TEXT_READ_TIMEOUT_MS,
  maxMemoryBytes: PDF_TEXT_PAGE_MAX_MEMORY_BYTES,
});

export class ElectronPdfTextReader {
  /** `limits` : essais seulement. */
  constructor(private readonly limits: SealedPageLimits = {}) {}

  /** Requêtes annulées par la session dédiée (essais : preuve que rien n'est sorti). */
  blockedTotal(): number {
    return page.blockedTotal();
  }

  /** Lit le texte du PDF `bytes` ; ne rejette jamais (un échec rend « illisible »). */
  async read(bytes: Uint8Array): Promise<PdfTextResult> {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > PDF_TEXT_READ_MAX_BYTES) return UNREADABLE;
    const outcome = await page.run(bytes, {}, this.limits);
    return outcome.ok ? (checkPdfTextResult(outcome.value) ?? UNREADABLE) : UNREADABLE;
  }

  /** Fichiers XML joints au PDF (D-1330), dans la même page ; ne rejette jamais. */
  async readXml(bytes: Uint8Array): Promise<PdfXmlResult> {
    const unreadable: PdfXmlResult = { ok: false, error: 'unreadable' };
    if (!(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > PDF_TEXT_READ_MAX_BYTES) return unreadable;
    const outcome = await page.run({ xml: bytes }, {}, this.limits);
    return outcome.ok ? (checkPdfXmlResult(outcome.value) ?? unreadable) : unreadable;
  }
}
