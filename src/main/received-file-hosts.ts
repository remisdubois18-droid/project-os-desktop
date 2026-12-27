/**
 * Sections OneNote, export XLSB et bases LibreOffice (D-751) lus dans des pages **en bac à sable** (SAP-06, audit du 21/12/2026 ; `sealed-page.ts`), à la
 * place de processus utilitaires qui avaient tous les droits du compte. La partie locale passe des octets : le module WebAssembly
 * ou le moteur SheetJS qu'elle a vérifiés, et le fichier reçu. Ce qui revient est contrôlé ici (forme et taille), puis revérifié en entier par elle
 * (`one-wasm-host.ts`, `xlsb.ts`).
 */
import { ONE_LIMITS } from '../core/documents/one';
import { checkOdbPageResult, checkOnePageResult, checkXlsbPageResult, XLSB_ENGINE_SHA256, XLSB_WORKER_SHA256, type OnePageInput, type SealedOutcome, type XlsbPageInput } from '../core/documents/sealed-readers';
import type { OdbReadInput } from '../core/imports/odb-reader';
import { sha256 } from '../backend/util/hash';
import { SEALED_MODULES_SCHEME, SealedPage, type SealedPageLimits } from './sealed-page';

/** Mémoire propre d'une page (Chromium, moteur, copies de l'entrée), en plus de ce que la lecture demande. */
const PAGE_MEMORY_BYTES = 512 * 1024 * 1024;

const onePage = new SealedPage({
  label: 'lecteur OneNote',
  scheme: 'pos-one-reader',
  partition: 'pos-lecture-onenote-isolee',
  script: ['sealed', 'one.js'],
  wasm: true,
  timeoutMs: ONE_LIMITS.timeoutMs,
  // Le module écrit lui-même son plafond de 512 Mio : celui-ci n'arrête que la page autour de lui.
  maxMemoryBytes: ONE_LIMITS.memoryBytes + PAGE_MEMORY_BYTES,
});

const xlsbPage = new SealedPage({
  label: 'export XLSB',
  scheme: SEALED_MODULES_SCHEME,
  partition: 'pos-export-xlsb-isole',
  script: ['sealed', 'xlsb.js'],
  module: true,
  timeoutMs: 30_000,
  maxMemoryBytes: 256 * 1024 * 1024 + PAGE_MEMORY_BYTES,
});

const odbPage = new SealedPage({
  label: 'lecteur de bases LibreOffice',
  scheme: 'pos-odb-reader',
  partition: 'pos-lecture-odb-isolee',
  script: ['sealed', 'odb.js'],
  timeoutMs: 30_000,
  maxMemoryBytes: 1024 * 1024 * 1024 + PAGE_MEMORY_BYTES,
});

/** Un résultat de forme ou de taille inattendue n'est pas relayé. */
function checked(outcome: SealedOutcome, check: (value: unknown) => unknown): SealedOutcome {
  if (!outcome.ok) return outcome;
  const value = check(outcome.value);
  return value === null ? { ok: false, reason: 'stopped' } : { ok: true, value };
}

/** Un appel du lecteur OneNote = une page neuve, détruite à la fin. */
export async function readOneInPage(input: OnePageInput, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
  return checked(await onePage.run(input, {}, limits), (value) => checkOnePageResult(value, ONE_LIMITS.outputBytes));
}

/** Conversion d'un classeur : le moteur et la conversion ne sont servis à la page que s'ils portent les empreintes de l'application. */
export async function convertXlsbInPage(input: XlsbPageInput, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
  if (sha256(input.engine) !== XLSB_ENGINE_SHA256 || sha256(input.worker) !== XLSB_WORKER_SHA256) return { ok: false, reason: 'stopped' };
  return checked(await xlsbPage.run(input.source, { 'xlsx.mjs': input.engine, 'worker.mjs': input.worker }, limits), checkXlsbPageResult);
}

/** Une base LibreOffice = une page neuve : elle reçoit les données de la base, jamais le fichier ni son chemin. */
export async function readOdbInPage(input: OdbReadInput, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
  return checked(await odbPage.run(input, {}, limits), checkOdbPageResult);
}
