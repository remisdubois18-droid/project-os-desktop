/**
 * Sections OneNote et export XLSB lus dans des pages **en bac à sable** (SAP-06, audit du 21/12/2026 ; `sealed-page.ts`), à la
 * place de processus utilitaires qui avaient tous les droits du compte. La partie locale passe des octets : le module WebAssembly
 * ou le moteur SheetJS qu'elle a vérifiés, et le fichier reçu. Elle revérifie tout ce qui revient (`one-wasm-host.ts`, `xlsb.ts`).
 */
import { ONE_LIMITS } from '../core/documents/one';
import { XLSB_ENGINE_SHA256, XLSB_WORKER_SHA256, type OnePageInput, type SealedOutcome, type XlsbPageInput } from '../core/documents/sealed-readers';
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

/** Un appel du lecteur OneNote = une page neuve, détruite à la fin. */
export function readOneInPage(input: OnePageInput, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
  return onePage.run(input, {}, limits);
}

/** Conversion d'un classeur : le moteur et la conversion ne sont servis à la page que s'ils portent les empreintes de l'application. */
export async function convertXlsbInPage(input: XlsbPageInput, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
  if (sha256(input.engine) !== XLSB_ENGINE_SHA256 || sha256(input.worker) !== XLSB_WORKER_SHA256) return { ok: false, reason: 'stopped' };
  return xlsbPage.run(input.source, { 'xlsx.mjs': input.engine, 'worker.mjs': input.worker }, limits);
}
