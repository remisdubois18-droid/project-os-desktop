/**
 * Parité du module WebAssembly et du binaire natif Linux qualifié (D-57 : aucun écart accepté) sur un corpus de mutants
 * déterministe (graines fixes, octets recréés à chaque exécution), plus robustesse de l'hôte sur un échantillon.
 * La référence est le binaire natif Linux x64 (build/one/linux-x64, exécutable ELF) : hors Linux x64, la comparaison est
 * impossible par conception et le fichier s'ignore avec ce motif (D-228 : recette Windows, composant wasm présent, natif
 * absent ; le module y est éprouvé par one-wasm-component.test.ts). Sous Linux x64 : la parité tourne quand le natif et le
 * module sont tous deux préparés ; sinon elle s'ignore avec son motif (US-025), sauf exigence (PROJECT_OS_REQUIRE_ONE=1 ou
 * PROJECT_OS_REQUIRE_ONE_WASM=1) qui fait échouer le fichier.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ONE_LIMITS, oneReadResultSchema } from '../../src/core/documents/one';
import { ONE_WASM_FILE, runOneWasm } from '../../src/backend/util/one-wasm-host';
import { createHash } from 'node:crypto';
import { exigerComposantOne, exigerLecteurOne } from '../helpers/exigence-composants.mjs';

/** Le projet de types Node n'embarque pas les types WebAssembly : interface minimale des seuls appels utilisés. */
interface WasmApi {
  Module: new (bytes: Uint8Array) => object;
  Instance: new (module: object, imports: object) => { exports: Record<string, unknown> };
}
const WA = (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly;

const root = join(__dirname, '../..');
const fixtures = join(root, 'tests/fixtures/formats/one');
const nativeDirectory = process.env.PROJECT_OS_ONE_COMPONENT ?? join(root, 'build/one/linux-x64');
const wasmDirectory = process.env.PROJECT_OS_ONE_WASM_COMPONENT ?? join(root, 'build/one/win32-x64');
const native = join(nativeDirectory, 'project-os-one');
const corpusUrl = pathToFileURL(join(root, 'scripts/one/fuzz-corpus.mjs')).href;
const SOURCES = ['page-levels', 'probe', 'table', 'multipage'] as const;
const PER_FILE = 1_500;

function nativeRun(bytes: Buffer) {
  const r = spawnSync(native, ['--read-section'], { input: bytes, maxBuffer: ONE_LIMITS.outputBytes + 1, timeout: ONE_LIMITS.timeoutMs });
  return { status: r.status, signal: r.signal, stdout: r.stdout.toString() };
}

const linuxX64 = process.platform === 'linux' && process.arch === 'x64';
// US-025 : sur Linux x64, natif et module non préparés (clone propre) : le fichier s'ignore avec son motif ; préparés ou
// exigés (PROJECT_OS_REQUIRE_ONE=1, PROJECT_OS_REQUIRE_ONE_WASM=1), un absent le fait échouer.
// Les deux gardes sont évaluées (pas de court-circuit) : chaque exigence posée est contrôlée.
const nativePret = linuxX64 && exigerLecteurOne(existsSync(native), `${native} absent`);
const modulePret = linuxX64 && exigerComposantOne(existsSync(join(wasmDirectory, ONE_WASM_FILE)), `${ONE_WASM_FILE} absent de ${wasmDirectory}`);
const composantsPrets = nativePret && modulePret;
const referenceNative = linuxX64 && composantsPrets;
const MOTIF = linuxX64
  ? 'parité D-57 : binaire natif (build/one/linux-x64) et module wasm (build/one/win32-x64) non préparés sur ce poste : node scripts/one/build.mjs, natif puis --target wasm'
  : `parité D-57 : la référence est le binaire natif Linux x64 (ELF), non exécutable sur ${process.platform}-${process.arch} ; le module wasm y est éprouvé par one-wasm-component.test.ts`;

describe.skipIf(!referenceNative)(referenceNative ? 'parité natif Linux / module wasm' : `parité natif Linux / module wasm — ignorée : ${MOTIF}`, () => {
  it('sur au moins 10 000 mutants (deux graines), le natif refuse si et seulement si le module refuse, avec le même code', async () => {
    const { mutants, FUZZ_SEEDS } = await import(corpusUrl);
    expect(FUZZ_SEEDS).toEqual([123456789, 987654321]);
    const sources = SOURCES.map((name) => ({ name, bytes: readFileSync(join(fixtures, `${name}.one`)) }));
    const module = new WA.Module(readFileSync(join(wasmDirectory, ONE_WASM_FILE)));
    const call = (bytes: Buffer): string => {
      const { exports } = new WA.Instance(module, {});
      const e = exports as unknown as { memory: { buffer: ArrayBuffer }; po_alloc(n: number): number; po_read_section(): number; po_out_ptr(): number };
      const at = e.po_alloc(bytes.length);
      new Uint8Array(e.memory.buffer, at, bytes.length).set(bytes);
      const length = e.po_read_section();
      return `${Buffer.from(new Uint8Array(e.memory.buffer, e.po_out_ptr(), length)).toString('utf8')}\n`;
    };
    let total = 0, accepted = 0, refused = 0;
    const divergences: string[] = [];
    // Les sept fichiers valides d'abord : mêmes octets de sortie que le natif.
    for (const name of ['probe', 'multipage', 'page-levels', 'table', 'unsupported-ink', 'unsupported-unknown', 'unsupported-warning']) {
      const bytes = readFileSync(join(fixtures, `${name}.one`));
      if (nativeRun(bytes).stdout !== call(bytes)) divergences.push(name);
    }
    for (const seed of FUZZ_SEEDS) {
      for (const mutant of mutants(seed, sources, PER_FILE) as Iterable<{ name: string; bytes: Buffer }>) {
        total += 1;
        const reference = nativeRun(mutant.bytes);
        const module_ = call(mutant.bytes);
        expect(reference.signal, mutant.name).toBeNull();
        if (reference.stdout !== module_) divergences.push(mutant.name);
        if (JSON.parse(reference.stdout).ok === true) accepted += 1; else refused += 1;
      }
    }
    // Tous les mutants sont comptés ; la liste des écarts non expliqués doit être vide.
    expect(total).toBeGreaterThanOrEqual(10_000);
    expect(accepted + refused).toBe(total);
    expect(refused).toBeGreaterThan(0);
    expect(divergences).toEqual([]);
  }, 600_000);

  it('l’hôte à processus séparé traite un échantillon du corpus sans piège ni dépassement', async () => {
    const { mutants, FUZZ_SEEDS } = await import(corpusUrl);
    const module = readFileSync(join(wasmDirectory, ONE_WASM_FILE));
    const sources = SOURCES.map((name) => ({ name, bytes: readFileSync(join(fixtures, `${name}.one`)) }));
    const moduleSha256 = createHash('sha256').update(module).digest('hex');
    let count = 0;
    for (const seed of FUZZ_SEEDS) {
      for (const mutant of mutants(seed, sources, 20) as Iterable<{ name: string; bytes: Buffer }>) {
        const r = await runOneWasm({ module, moduleSha256, mode: '--read-section', input: mutant.bytes });
        const reference = nativeRun(mutant.bytes);
        expect(r.timedOut, mutant.name).toBe(false);
        expect(r.outputExceeded, mutant.name).toBe(false);
        expect([0, 2], mutant.name).toContain(r.code);
        expect(r.stdout, mutant.name).toBe(reference.stdout);
        expect(oneReadResultSchema.safeParse(JSON.parse(r.stdout)).success, mutant.name).toBe(true);
        count += 1;
      }
    }
    expect(count).toBe(FUZZ_SEEDS.length * SOURCES.length * 20);
  }, 300_000);
});
