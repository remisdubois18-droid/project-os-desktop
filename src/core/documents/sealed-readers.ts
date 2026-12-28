/**
 * Lecture des fichiers reçus dans une page **en bac à sable** (SAP-06, audit du 21/12/2026) : formes échangées entre la partie
 * locale, le processus principal (`src/main/sealed-page.ts`) et les pages de lecture (`src/renderer/sealed/`). Seuls des octets
 * passent, jamais un chemin ; ce qui revient d'une page n'est pas sûr et repasse par les contrôles de ce fichier.
 */

/** Canaux du seul pont d'une page de lecture (`src/preload/preload-sealed-page.ts`). */
export const SEALED_INPUT_CHANNEL = 'pos-sealed-page:input';
export const SEALED_DONE_CHANNEL = 'pos-sealed-page:done';

/** Pont vu par la page : l'entrée une fois, le résultat une fois. */
export interface SealedPageBridge {
  take(): Promise<unknown>;
  done(result: unknown): void;
}

/** Lecture arrêtée : délai dépassé, mémoire au-delà du plafond, ou page arrêtée (plantage, chargement impossible). */
export type SealedFailure = 'timeout' | 'memory' | 'stopped';
/** Issue d'une lecture vue par l'appelant ; `value` n'est pas sûr. */
export type SealedOutcome = { ok: true; value: unknown } | { ok: false; reason: SealedFailure };

export const SEALED_FAILURES: readonly SealedFailure[] = ['timeout', 'memory', 'stopped'];

/** Issue reçue d'un autre processus : toute forme inattendue compte comme une page arrêtée. */
export function checkSealedOutcome(value: unknown): SealedOutcome {
  if (typeof value === 'object' && value !== null) {
    const o = value as { ok?: unknown; value?: unknown; reason?: unknown };
    if (o.ok === true) return { ok: true, value: o.value };
    if (o.ok === false && SEALED_FAILURES.includes(o.reason as SealedFailure)) return { ok: false, reason: o.reason as SealedFailure };
  }
  return { ok: false, reason: 'stopped' };
}

/** Un appel du lecteur OneNote : module WebAssembly vérifié par la partie locale, mode, octets de la section. */
export interface OnePageInput {
  module: Uint8Array;
  mode: '--capabilities' | '--read-section';
  input: Uint8Array;
}
/** Mêmes codes que le programme lancé sous Node (`one-wasm-host.ts`) ; `output` : JSON du module, vide en cas d'échec. */
export interface OnePageResult {
  code: number;
  output: Uint8Array;
}

/** Résultat du lecteur OneNote, vérifié (forme et taille) ; `null` s'il est inutilisable. */
export function checkOnePageResult(value: unknown, maxOutputBytes: number): OnePageResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const { code, output } = value as { code?: unknown; output?: unknown };
  if (!Number.isInteger(code) || !(output instanceof Uint8Array) || output.byteLength > maxOutputBytes) return null;
  return { code: code as number, output };
}

/** Empreintes du composant XLSB (SheetJS officiel et conversion de Project OS), fixées dans l'application construite. */
export const XLSB_ENGINE_SHA256 = '1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db';
export const XLSB_WORKER_SHA256 = '1768265a8306969f4b570205ebf353686be7c2395cc91e6d8379caaa08593839';
/** Classeur exporté le plus gros accepté. */
export const XLSB_MAX_OUTPUT_BYTES = 10 * 1024 * 1024;

/** Une conversion XLSB : code du composant, déjà vérifié par la partie locale et revérifié par le processus principal, et classeur. */
export interface XlsbPageInput {
  engine: Uint8Array;
  worker: Uint8Array;
  source: Uint8Array;
}
/** `counts` n'est pas contrôlé ici : l'appelant le compare à ses propres comptes. */
export type XlsbPageResult = { ok: true; bytes: Uint8Array; counts: unknown } | { ok: false; error: string };

/** Résultat de la conversion XLSB, vérifié (forme et taille) ; `null` s'il est inutilisable. */
export function checkXlsbPageResult(value: unknown): XlsbPageResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const { ok, bytes, counts, error } = value as { ok?: unknown; bytes?: unknown; counts?: unknown; error?: unknown };
  if (ok === false && typeof error === 'string' && error.length <= 80) return { ok, error };
  if (ok === true && bytes instanceof Uint8Array && bytes.byteLength > 0 && bytes.byteLength <= XLSB_MAX_OUTPUT_BYTES) return { ok, bytes, counts };
  return null;
}

/** Bases LibreOffice (D-751) : résultat JSON du lecteur, en octets, ou clé d'un refus connu de la partie locale. */
export type OdbPageResult = { ok: true; json: Uint8Array } | { ok: false; error: string };
export const ODB_PAGE_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/** Résultat du lecteur de bases LibreOffice, vérifié (forme et taille) ; `null` s'il est inutilisable. */
export function checkOdbPageResult(value: unknown): OdbPageResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const { ok, json, error } = value as { ok?: unknown; json?: unknown; error?: unknown };
  if (ok === false && typeof error === 'string' && error.length <= 80) return { ok, error };
  if (ok === true && json instanceof Uint8Array && json.byteLength > 0 && json.byteLength <= ODB_PAGE_MAX_OUTPUT_BYTES) return { ok, json };
  return null;
}
