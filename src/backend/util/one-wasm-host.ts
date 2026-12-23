/**
 * Hôte du lecteur ONE en WebAssembly (Windows, décision D-57) : le module n'a aucun import et tourne à part, dans une page ou un
 * processus détruit après chaque appel. Le moteur WebAssembly n'est PAS une frontière du système d'exploitation : dans
 * l'application, cette frontière est le bac à sable de la page (SAP-06, `src/main/sealed-page.ts`) ; sous Node (essais), le
 * modèle de permissions de Node. S'y ajoutent l'absence d'import dans le module (aucune fonction hôte), son plafond de mémoire
 * écrit dans le module et le délai (docs/formats/LECTEUR_ONE.md, « Windows »).
 * Aucun repli : un module absent, altéré ou invalide est refusé par l'appelant, jamais lu sans ces plafonds.
 */
import { chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ONE_LIMITS } from '../../core/documents/one';
import { checkOnePageResult, checkSealedOutcome, type OnePageInput } from '../../core/documents/sealed-readers';
import { appIsPackaged } from '../app/packaged';
import { readBoundedFile } from './bounded-file';
import type { ExternalProcessResult } from './external-process';
import { runNodeModule, type NodeProcessHost } from './node-process';
import { sha256 } from './hash';

/** Plafond de mémoire du module, en pages WebAssembly de 64 Kio (512 Mio, comme `--max-memory` de build.mjs). */
export const ONE_WASM_MAX_PAGES = ONE_LIMITS.memoryBytes / 65_536;
export const ONE_WASM_FILE = 'project-os-one.wasm';
/** Exports exigés d'un module de lecture ; les autres exports (`__data_end`, `__heap_base`…) restent inertes. */
export const ONE_WASM_EXPORTS = ['memory', 'po_alloc', 'po_read_section', 'po_capabilities', 'po_out_ptr'] as const;

export interface WasmModuleInfo { imports: number; memories: { min: number; max: number | null }[]; exports: string[] }

/**
 * Lit l'en-tête du module sans le compiler : nombre d'imports, bornes de mémoire, noms exportés. Un fichier qui n'est pas
 * un module WebAssembly bien formé lève une erreur. Aucun octet du module n'est exécuté ni compilé ici.
 */
export function inspectWasmModule(bytes: Uint8Array): WasmModuleInfo {
  const malformed = (): never => { throw new Error('Module WebAssembly mal formé'); };
  let position = 0;
  const byte = (): number => { if (position >= bytes.length) return malformed(); return bytes[position++]!; };
  const leb = (): number => {
    let value = 0, shift = 0;
    for (let index = 0; index < 5; index += 1) {
      const next = byte();
      value += (next & 0x7f) * 2 ** shift;
      if ((next & 0x80) === 0) return value;
      shift += 7;
    }
    return malformed();
  };
  if (bytes.length < 8 || bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d ||
      bytes[4] !== 0x01 || bytes[5] !== 0x00 || bytes[6] !== 0x00 || bytes[7] !== 0x00) return malformed();
  position = 8;
  const info: WasmModuleInfo = { imports: 0, memories: [], exports: [] };
  while (position < bytes.length) {
    const id = byte(), size = leb(), end = position + size;
    if (end > bytes.length) return malformed();
    if (id === 2) info.imports += leb();
    else if (id === 5) {
      for (let count = leb(); count > 0; count -= 1) {
        const flag = byte();
        if (flag !== 0x00 && flag !== 0x01) return malformed(); // mémoire partagée ou 64 bits : refusée
        const min = leb();
        info.memories.push({ min, max: flag === 0x01 ? leb() : null });
      }
    } else if (id === 7) {
      for (let count = leb(); count > 0; count -= 1) {
        const length = leb();
        if (position + length > end) return malformed();
        info.exports.push(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(position, position + length)));
        position += length; byte(); leb();
      }
    }
    position = end;
  }
  return info;
}

/** Conditions du module avant toute instanciation : aucun import, une seule mémoire plafonnée, exports de lecture. */
export function oneWasmModuleProblem(bytes: Uint8Array): string | null {
  let info: WasmModuleInfo;
  try { info = inspectWasmModule(bytes); } catch { return 'module mal formé'; }
  if (info.imports !== 0) return 'le module déclare des imports';
  const [memory] = info.memories;
  if (info.memories.length !== 1 || !memory || memory.max === null || memory.max > ONE_WASM_MAX_PAGES) return 'plafond de mémoire absent ou trop haut';
  if (ONE_WASM_EXPORTS.some((name) => !info.exports.includes(name))) return 'exports de lecture absents';
  return null;
}

/**
 * Programme du processus hôte des essais sous Node, écrit dans le dossier privé (même lecture que `src/renderer/sealed/one-page.ts`). Entrée : octets de la
 * section dans `input.bin` du dossier privé ; sortie : JSON du module suivi d'une fin de ligne, comme le binaire natif ; code 0 (succès ou
 * capacités), 2 (refus structuré), 64 (appel inconnu), 66 (entrée trop grande), 70 (piège, erreur du moteur), 71 (module
 * refusé par la vérification des imports), 72 (réservation impossible). Les imports sont revérifiés avant toute
 * instanciation, et l'objet d'import fourni est vide.
 */
const HOST_SOURCE = `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const INPUT_MAX = ${ONE_LIMITS.inputBytes} + 1;
const REQUIRED = ${JSON.stringify(ONE_WASM_EXPORTS)};
const done = (code) => process.exit(code);
// Entrée : fichier privé du dossier.
async function input() {
  const file = path.join(__dirname, 'input.bin');
  const size = fs.statSync(file).size;
  if (size > INPUT_MAX) return null;
  return fs.readFileSync(file);
}
(async () => {
  try {
    const mode = process.argv[2];
    if (mode !== '--capabilities' && mode !== '--read-section') return done(64);
    const module = new WebAssembly.Module(fs.readFileSync(path.join(__dirname, ${JSON.stringify(ONE_WASM_FILE)})));
    const exported = new Set(WebAssembly.Module.exports(module).map((entry) => entry.name));
    if (WebAssembly.Module.imports(module).length !== 0 || REQUIRED.some((name) => !exported.has(name))) return done(71);
    const exports = new WebAssembly.Instance(module, {}).exports;
    let length;
    if (mode === '--capabilities') length = exports.po_capabilities();
    else {
      const bytes = await input();
      if (bytes === null) return done(66);
      const at = exports.po_alloc(bytes.length);
      if (!at) return done(72);
      new Uint8Array(exports.memory.buffer, at, bytes.length).set(bytes);
      length = exports.po_read_section();
    }
    // La mémoire est relue après l'appel : memory.buffer peut avoir été remplacé par une croissance.
    const out = Buffer.from(new Uint8Array(exports.memory.buffer, exports.po_out_ptr(), length));
    const ok = JSON.parse(out.toString('utf8')).ok === true;
    process.stdout.write(Buffer.concat([out, Buffer.from('\\n')]), () => done(mode === '--capabilities' || ok ? 0 : 2));
  } catch { done(70); }
})();
`;

export type OneWasmMode = '--capabilities' | '--read-section';
export interface OneWasmRun {
  /** Octets du module, déjà vérifiés par le manifeste épinglé ; l'empreinte est revérifiée sur la copie privée. */
  module: Uint8Array;
  moduleSha256: string;
  mode: OneWasmMode;
  /** Section à lire (mode `--read-section`), 16 Mio + 1 octet au plus : le module répond lui-même `INPUT_LIMIT`. */
  input?: Uint8Array;
  /** Délai de l'hôte ; la valeur par défaut est celle de la lecture native (8 s). Réduit seulement par les essais. */
  timeoutMs?: number;
}

/**
 * SAP-06 (audit du 21/12/2026) : lecture dans une page en bac à sable du processus principal (`src/main/received-file-hosts.ts`),
 * installée par la partie locale au démarrage de l'application. Elle reçoit des octets, jamais un chemin ; son issue n'est pas
 * sûre et elle est revérifiée ici. Absente (essais sous Node) : le processus séparé, sous le modèle de permissions de Node.
 */
export type OnePageReader = (input: OnePageInput, timeoutMs: number) => Promise<unknown>;
let pageReader: OnePageReader | null = null;
/** Installé une fois par la partie locale (`backend/process/service.ts`) ; `null` le retire. */
export function registerOnePageReader(reader: OnePageReader | null): void {
  pageReader = reader;
}

/** Issue de la page sous la forme rendue par un processus : mêmes codes, mêmes drapeaux, jamais un texte partiel. */
async function runInPage(reader: OnePageReader, run: OneWasmRun): Promise<ExternalProcessResult> {
  if (sha256(run.module) !== run.moduleSha256) throw new Error('Le module OneNote a changé.');
  const closed = (over: Partial<ExternalProcessResult>): ExternalProcessResult => ({ code: null, stdout: '', stderr: '', timedOut: false, outputExceeded: false, ...over });
  const outcome = checkSealedOutcome(await reader({ module: run.module, mode: run.mode, input: run.input ?? new Uint8Array(0) }, run.timeoutMs ?? ONE_LIMITS.timeoutMs));
  if (!outcome.ok) return closed({ timedOut: outcome.reason === 'timeout' });
  // Le retour à la ligne ajouté compte dans la borne, comme pour un processus.
  const result = checkOnePageResult(outcome.value, ONE_LIMITS.outputBytes - 1);
  if (!result) return closed({});
  return closed({ code: result.code, stdout: result.output.byteLength ? `${Buffer.from(result.output).toString('utf8')}\n` : '' });
}

const ordinary = { noFollow: true, checkMtime: true };
const refusal = (code: string): ExternalProcessResult => ({
  code: 2, stderr: '', timedOut: false, outputExceeded: false,
  stdout: `${JSON.stringify({ protocol: 'project-os-one/1', ok: false, error: { code }, losses: [] })}\n`,
});

/**
 * Un appel = une page ou un processus neuf, détruit à la fin : délai dépassé, sortie excessive ou piège du module sont des échecs
 * fermés (code non nul ou drapeaux du résultat), jamais un texte partiel. Entrée de plus de 16 Mio + 1 : refus `INPUT_LIMIT`
 * sans lancer de processus.
 */
export async function runOneWasm(run: OneWasmRun, host?: NodeProcessHost, reader: OnePageReader | null = pageReader): Promise<ExternalProcessResult> {
  if (run.input && run.input.byteLength > ONE_LIMITS.inputBytes + 1) return refusal('INPUT_LIMIT');
  if (reader) return runInPage(reader, run);
  if (appIsPackaged()) throw new Error('Lecture isolée indisponible : jamais hors de la page en bac à sable (SAP-06).');
  const directory = mkdtempSync(join(tmpdir(), 'project-os-one-wasm-'));
  try {
    chmodSync(directory, 0o700);
    // Chemin réel (noms longs sous Windows) : le modèle de permissions de Node compare les chemins tels quels.
    const real = realpathSync.native(directory);
    writeFileSync(join(real, ONE_WASM_FILE), run.module, { flag: 'wx', mode: 0o400 });
    writeFileSync(join(real, 'host.cjs'), HOST_SOURCE, { flag: 'wx', mode: 0o400 });
    if (sha256(readBoundedFile(join(real, ONE_WASM_FILE), run.module.byteLength, 'Le module OneNote privé', ordinary)) !== run.moduleSha256) {
      throw new Error('La copie privée du module OneNote a changé.');
    }
    if (run.mode === '--read-section') writeFileSync(join(real, 'input.bin'), run.input ?? new Uint8Array(0), { flag: 'wx', mode: 0o400 });
    const env: NodeJS.ProcessEnv = { LANG: 'C.UTF-8', TZ: 'UTC' };
    if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    // Essais sous Node : lecture du seul dossier privé, aucune écriture, ni processus enfant, ni thread, ni module natif.
    const execArgv = ['--permission', `--allow-fs-read=${real}`, '--max-old-space-size=256', '--disable-proto=throw', '--no-addons'];
    return await runNodeModule({
      modulePath: join(real, 'host.cjs'), args: [run.mode], execArgv, cwd: real, env, serviceName: 'Lecteur OneNote',
      timeoutMs: run.timeoutMs ?? ONE_LIMITS.timeoutMs, maxStdoutBytes: ONE_LIMITS.outputBytes, maxStderrBytes: ONE_LIMITS.stderrBytes,
    }, host);
  } finally { rmSync(directory, { recursive: true, force: true }); }
}
