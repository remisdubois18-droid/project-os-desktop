/** Lecteur ONE en WebAssembly (voie C, D-57) : contrat, chargement par plateforme, hôte à processus séparé, échecs fermés. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ONE_ENGINE_REVISION, ONE_LIMITS, ONE_PROTOCOL, oneCapabilitiesSchema, oneComponentManifestSchema, oneReadResultSchema } from '../../src/core/documents/one';
import { oneStatus, oneStatusForTarget, readOneForTarget, type OneSourceSnapshot } from '../../src/backend/modules/documents/one';
import { ONE_WASM_FILE, inspectWasmModule, oneWasmModuleProblem, runOneWasm } from '../../src/backend/util/one-wasm-host';
import * as processRunner from '../../src/backend/util/node-process';
import { exigerComposantOne } from '../helpers/exigence-composants.mjs';

/** Le projet de types Node n'embarque pas les types WebAssembly : interface minimale des seuls appels utilisés. */
interface WasmApi {
  Module: { new (bytes: Uint8Array): object; imports(module: object): unknown[] };
  Instance: new (module: object, imports: object) => { exports: Record<string, unknown> };
}
interface WasmMemory { buffer: ArrayBuffer; grow(pages: number): number }
const WA = (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly;

const root = join(__dirname, '../..');
const fixtures = join(root, 'tests/fixtures/formats/one');
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const windows = { platform: 'win32', arch: 'x64' } as const;
const wasmDirectory = process.env.PROJECT_OS_ONE_WASM_COMPONENT ?? join(root, 'build/one/win32-x64');
// D-228 : recette Windows, composant vérifié (PROJECT_OS_REQUIRE_ONE_WASM=1) : son absence fait échouer le fichier dès le
// chargement, avec la cause. Sans la variable (US-025) : les essais du module réel s'ignorent avec leur motif ; ceux des
// modules fabriqués à la main tournent toujours.
const moduleReel = exigerComposantOne(existsSync(join(wasmDirectory, 'manifest.json')) && existsSync(join(wasmDirectory, ONE_WASM_FILE)), `manifest.json ou ${ONE_WASM_FILE} absent de ${wasmDirectory}`);
const MOTIF_MODULE = `module OneNote WebAssembly non préparé (${wasmDirectory}) : node scripts/one/build.mjs --target wasm`;
/** Essai du module réel : ignoré avec son motif quand le composant n'est pas préparé (et pas exigé). */
const itReel = moduleReel ? it : (titre: string, ..._reste: unknown[]) => it.skip(`${titre} — ignoré : ${MOTIF_MODULE}`, () => {});
const fixtureNames = ['probe', 'multipage', 'page-levels', 'table', 'unsupported-ink', 'unsupported-unknown', 'unsupported-warning'] as const;
const expectedOf = (name: string) => JSON.parse(readFileSync(join(fixtures, `${name}.expected.json`), 'utf8'));
const snapshot = (bytes: Buffer): OneSourceSnapshot => ({ bytes, sha256: sha(bytes), sourceName: 'section.one' });

function realModule(): Buffer {
  const path = join(wasmDirectory, ONE_WASM_FILE);
  if (!existsSync(path)) throw new Error(`Module absent (${path}) : node scripts/one/build.mjs --target wasm --cargo … --rustc …`);
  return readFileSync(path);
}
const realManifestHash = () => sha(readFileSync(join(wasmDirectory, 'manifest.json')));

// --- Modules fabriqués à la main (aucun outil externe) -------------------------------------------------------------
const leb = (value: number): number[] => { const out: number[] = []; let n = value; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };
const section = (id: number, body: number[]) => [id, ...leb(body.length), ...body];
const text = (value: string) => [...leb(value.length), ...Buffer.from(value)];
const UNREACHABLE = [0x00, 0x0b];
const LOOP_FOREVER = [0x03, 0x40, 0x0c, 0x00, 0x0b, 0x41, 0x00, 0x0b];
/** Fait croître la mémoire par 16 Mio jusqu'au refus, puis piège comme un échec d'allocation du module réel. */
const GROW_THEN_TRAP = [0x03, 0x40, 0x41, 0x80, 0x02, 0x40, 0x00, 0x41, 0x7f, 0x46, 0x04, 0x40, 0x00, 0x0b, 0x0c, 0x00, 0x0b, 0x41, 0x00, 0x0b];
interface FakeOptions { imports?: number; maxPages?: number | null; read?: number[]; caps?: number[]; exports?: readonly string[] }
function fakeModule({ imports = 0, maxPages = 8192, read = UNREACHABLE, caps = UNREACHABLE, exports }: FakeOptions = {}): Buffer {
  const bodies = [[0x41, 0x01, 0x0b], read, caps, [0x41, 0x00, 0x0b]].map((body) => [...leb(body.length + 1), 0x00, ...body]);
  const names = exports ?? ['po_alloc', 'po_read_section', 'po_capabilities', 'po_out_ptr'];
  return Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, [0x02, 0x60, 0x00, 0x01, 0x7f, 0x60, 0x01, 0x7f, 0x01, 0x7f]),
    ...(imports ? section(2, [...leb(imports), ...Array.from({ length: imports }).flatMap(() => [...text('env'), ...text('host'), 0x00, 0x00])]) : []),
    ...section(3, [0x04, 0x01, 0x00, 0x00, 0x00]),
    ...section(5, [0x01, ...(maxPages === null ? [0x00, 0x01] : [0x01, 0x01, ...leb(maxPages)])]),
    ...section(7, [...leb(names.length + 1), ...text('memory'), 0x02, 0x00, ...names.flatMap((name, index) => [...text(name), 0x00, ...leb(imports + index)])]),
    ...section(10, [0x04, ...bodies.flat()])]);
}

const temporary: string[] = [];
/** Composant minimal conforme au manifeste (cinq entrées au moins), autour du module donné. */
function fabricatedComponent(module: Buffer, tamper?: (directory: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), 'one-wasm-test-')); temporary.push(directory);
  const probe = readFileSync(join(fixtures, 'probe.one')), expected = readFileSync(join(fixtures, 'probe.expected.json'));
  mkdirSync(join(directory, 'licenses')); mkdirSync(join(directory, 'sources'));
  writeFileSync(join(directory, ONE_WASM_FILE), module); writeFileSync(join(directory, 'probe.one'), probe);
  writeFileSync(join(directory, 'probe.expected.json'), expected);
  writeFileSync(join(directory, 'licenses/MPL-2.0.txt'), 'licence'); writeFileSync(join(directory, 'sources/README.md'), 'sources');
  const entry = (path: string, role: string) => { const bytes = readFileSync(join(directory, path)); return { path, bytes: bytes.length, sha256: sha(bytes), role }; };
  const manifest = { schema: 'project-os-one-component/1', protocol: ONE_PROTOCOL,
    engine: { name: 'onenote_parser', version: '2.0.0', revision: ONE_ENGINE_REVISION },
    target: { platform: 'win32', arch: 'x64', triple: 'wasm32-unknown-unknown', qualified: true },
    files: [entry(ONE_WASM_FILE, 'binary'), entry('probe.one', 'probe'), entry('probe.expected.json', 'probe-expected'),
      entry('licenses/MPL-2.0.txt', 'license'), entry('sources/README.md', 'source')] };
  writeFileSync(join(directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  tamper?.(directory);
  return { directory, manifestSha256: sha(readFileSync(join(directory, 'manifest.json'))) };
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe('contrat : quota du module et cible wasm', () => {
  const limits = Object.fromEntries(['inputBytes', 'outputBytes', 'pages', 'blocks', 'textBytes', 'depth', 'nodes'].map((key) => [key, ONE_LIMITS[key as keyof typeof ONE_LIMITS]]));
  const capabilities = (osLimits: unknown) => ({ protocol: ONE_PROTOCOL, ok: true, engine: { name: 'onenote_parser', version: '2.0.0', revision: ONE_ENGINE_REVISION },
    formats: ['one'], operations: ['read-section'], limits, osLimits });
  it('accepte osLimits.kind wasm-memory, sans CPU, et refuse les valeurs incohérentes', () => {
    const wasm = { installed: true, kind: 'wasm-memory', memoryBytes: ONE_LIMITS.memoryBytes };
    expect(oneCapabilitiesSchema.safeParse(capabilities(wasm)).success).toBe(true);
    for (const bad of [{ ...wasm, installed: false }, { ...wasm, memoryBytes: ONE_LIMITS.memoryBytes + 1 }, { ...wasm, cpuSeconds: 5 },
      { ...wasm, kind: 'autre' }, { installed: true, kind: 'posix-rlimit', memoryBytes: ONE_LIMITS.memoryBytes }]) {
      expect(oneCapabilitiesSchema.safeParse(capabilities(bad)).success, JSON.stringify(bad)).toBe(false);
    }
    expect(oneCapabilitiesSchema.safeParse(capabilities({ installed: true, kind: 'posix-rlimit', memoryBytes: ONE_LIMITS.memoryBytes, cpuSeconds: 5 })).success).toBe(true);
  });
  itReel('le manifeste wasm garde le même schéma : cible win32-x64', () => {
    const manifest = JSON.parse(readFileSync(join(wasmDirectory, 'manifest.json'), 'utf8'));
    expect(oneComponentManifestSchema.safeParse(manifest).success).toBe(true);
    expect(manifest.target).toEqual({ platform: 'win32', arch: 'x64', triple: 'wasm32-unknown-unknown', qualified: true });
  });
});

describe('chargement par plateforme (la plateforme est un paramètre interne, jamais une variable d’environnement)', () => {
  itReel('loadComponent accepte win32-x64 avec le manifeste wasm épinglé et la sonde réelle passe par l’hôte', async () => {
    const status = await oneStatusForTarget(windows, { expectedManifestSha256: realManifestHash() });
    expect(status).toMatchObject({ available: true, reason: 'AVAILABLE', component: { platform: 'win32', arch: 'x64', binarySha256: sha(realModule()) } });
  });
  it('D-341 (W3d) : sous Windows le produit active le lecteur ; une autre plateforme reste refusée sans processus lancé', async () => {
    const spy = vi.spyOn(processRunner, 'runNodeModule');
    const original = Object.getOwnPropertyDescriptor(process, 'platform')!;
    const originalArch = Object.getOwnPropertyDescriptor(process, 'arch')!;
    // Composant fabriqué sans import (sonde refusée) : prouve que le produit va jusqu'au composant, sans le qualifier.
    const component = fabricatedComponent(fakeModule({}));
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    Object.defineProperty(process, 'platform', { value: 'win32' });
    Object.defineProperty(process, 'arch', { value: 'x64' });
    try { expect(await oneStatus()).not.toMatchObject({ reason: 'UNSUPPORTED_PLATFORM' }); }
    finally { Object.defineProperty(process, 'platform', original); Object.defineProperty(process, 'arch', originalArch); }
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    spy.mockClear();
    try { expect(await oneStatus()).toMatchObject({ available: false, reason: 'UNSUPPORTED_PLATFORM', component: null }); }
    finally { Object.defineProperty(process, 'platform', original); }
    expect(spy).not.toHaveBeenCalled();
  });
  it('refuse un module avec un import avant toute instanciation (aucun processus lancé)', async () => {
    const component = fabricatedComponent(fakeModule({ imports: 1 }));
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    const spy = vi.spyOn(processRunner, 'runNodeModule');
    expect(await oneStatusForTarget(windows, { expectedManifestSha256: component.manifestSha256 })).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(spy).not.toHaveBeenCalled();
    expect(oneWasmModuleProblem(fakeModule({ imports: 1 }))).toBe('le module déclare des imports');
  });
  it.each([['sans plafond de mémoire', { maxPages: null }], ['plafond trop haut', { maxPages: 8193 }], ['exports absents', { exports: ['po_alloc'] }]] as const)('refuse un module %s', async (_name, options) => {
    const component = fabricatedComponent(fakeModule(options));
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    expect(await oneStatusForTarget(windows, { expectedManifestSha256: component.manifestSha256 })).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
  });
  it('refuse un module d’une empreinte différente de celle du manifeste épinglé', async () => {
    const component = fabricatedComponent(fakeModule(), (directory) => writeFileSync(join(directory, ONE_WASM_FILE), fakeModule({ read: LOOP_FOREVER })));
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    const spy = vi.spyOn(processRunner, 'runNodeModule');
    expect(await oneStatusForTarget(windows, { expectedManifestSha256: component.manifestSha256 })).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(spy).not.toHaveBeenCalled();
  });
  it('refuse un manifeste dont l’empreinte n’est pas épinglée, et un composant absent : aucun repli sans plafonds', async () => {
    const component = fabricatedComponent(fakeModule());
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    expect(await oneStatusForTarget(windows, { expectedManifestSha256: 'a'.repeat(64) })).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    vi.stubEnv('PROJECT_OS_ONE_DIR', join(component.directory, 'absent'));
    expect(await oneStatusForTarget(windows, { expectedManifestSha256: component.manifestSha256 })).toMatchObject({ available: false, reason: 'COMPONENT_MISSING' });
  });
  it('un module qui piège à la sonde rend le lecteur indisponible, jamais disponible', async () => {
    const component = fabricatedComponent(fakeModule());
    vi.stubEnv('PROJECT_OS_ONE_DIR', component.directory);
    const status = await oneStatusForTarget(windows, { expectedManifestSha256: component.manifestSha256 });
    expect(status.available).toBe(false);
  });
});

describe('hôte : processus séparé, sept fichiers fictifs, échecs fermés', () => {
  const run = (mode: '--capabilities' | '--read-section', input?: Uint8Array, module = realModule(), timeoutMs?: number, port?: processRunner.NodeProcessHost) =>
    runOneWasm({ module, moduleSha256: sha(module), mode, ...(input ? { input } : {}), ...(timeoutMs ? { timeoutMs } : {}) }, port);

  itReel('rend les attendus des sept fichiers fictifs, avec le code de sortie du binaire natif', async () => {
    for (const name of fixtureNames) {
      const r = await run('--read-section', readFileSync(join(fixtures, `${name}.one`)));
      const expected = expectedOf(name);
      expect(JSON.parse(r.stdout), name).toEqual(expected);
      expect(r.code, name).toBe(expected.ok ? 0 : 2);
      expect(r.stderr).toBe(''); expect(r.timedOut).toBe(false); expect(r.outputExceeded).toBe(false);
      expect(r.stdout.endsWith('\n') && r.stdout.split('\n').filter(Boolean).length === 1).toBe(true);
      expect(oneReadResultSchema.safeParse(JSON.parse(r.stdout)).success).toBe(true);
    }
  });
  itReel('déclare ses capacités (plafond de mémoire du module, sans quota de CPU)', async () => {
    const r = await run('--capabilities');
    expect(r.code).toBe(0);
    expect(oneCapabilitiesSchema.parse(JSON.parse(r.stdout)).osLimits).toEqual({ installed: true, kind: 'wasm-memory', memoryBytes: ONE_LIMITS.memoryBytes });
  });
  itReel('le module livré n’a aucun import et son plafond de mémoire est écrit dans le module', () => {
    const module = realModule();
    const info = inspectWasmModule(module);
    expect(info.imports).toBe(0);
    expect(info.memories).toHaveLength(1);
    expect(info.memories[0]!.max).toBe(8192);
    expect(WA.Module.imports(new WA.Module(module))).toEqual([]);
    const { exports } = new WA.Instance(new WA.Module(module), {});
    const memory = exports.memory as WasmMemory;
    expect(() => memory.grow(8192)).toThrow(RangeError);
    expect(() => memory.grow(1)).not.toThrow();
    expect(oneWasmModuleProblem(module)).toBeNull();
  });
  itReel('lit une entrée de 16 Mio (limite exacte) et refuse 16 Mio + 1 sans plantage', async () => {
    const limit = Buffer.alloc(ONE_LIMITS.inputBytes, 65), over = Buffer.alloc(ONE_LIMITS.inputBytes + 1, 65);
    const exact = await run('--read-section', limit);
    expect(exact.code).toBe(2);
    expect(JSON.parse(exact.stdout)).toEqual({ protocol: ONE_PROTOCOL, ok: false, error: { code: 'UNREADABLE_OR_UNSUPPORTED_SECTION' }, losses: [] });
    const refused = await run('--read-section', over);
    expect(refused.code).toBe(2);
    expect(JSON.parse(refused.stdout)).toEqual({ protocol: ONE_PROTOCOL, ok: false, error: { code: 'INPUT_LIMIT' }, losses: [] });
    const huge = await run('--read-section', Buffer.alloc(ONE_LIMITS.inputBytes + 2, 65));
    expect(JSON.parse(huge.stdout).error.code).toBe('INPUT_LIMIT');
  }, 60_000);
  it('un piège du module (mémoire épuisée ou arrêt) est un échec fermé : aucun texte, code non nul, hôte intact', async () => {
    for (const read of [UNREACHABLE, GROW_THEN_TRAP]) {
      const r = await run('--read-section', Buffer.from('x'), fakeModule({ read }));
      expect(r.code).toBe(70); expect(r.stdout).toBe(''); expect(r.timedOut).toBe(false);
    }
  }, 60_000);
  it('un délai dépassé arrête le processus hôte (lui-même, pas seulement la lecture)', async () => {
    let pid: number | undefined;
    const port: processRunner.NodeProcessHost = { fork: (file, args, options) => { const child = processRunner.childProcessHost.fork(file, args, options); pid = child.pid; return child; } };
    const started = Date.now();
    const r = await run('--read-section', Buffer.from('x'), fakeModule({ read: LOOP_FOREVER }), 1_000, port);
    expect(r.timedOut).toBe(true); expect(r.stdout).toBe('');
    expect(Date.now() - started).toBeLessThan(6_000);
    expect(pid).toBeGreaterThan(0);
    let alive = true;
    for (let attempt = 0; attempt < 50 && alive; attempt += 1) {
      try { process.kill(pid!, 0); await new Promise((resolve) => setTimeout(resolve, 100)); } catch { alive = false; }
    }
    expect(alive).toBe(false);
  }, 30_000);
  itReel('lance l’hôte avec le modèle de permissions de Node : lecture du seul dossier privé, aucune écriture, aucun module natif', async () => {
    let launched: readonly string[] = [];
    const port: processRunner.NodeProcessHost = { fork: (file, args, options) => { launched = options.execArgv ?? []; return processRunner.childProcessHost.fork(file, args, options); } };
    expect((await run('--capabilities', undefined, realModule(), undefined, port)).code).toBe(0);
    expect(launched).toContain('--permission');
    expect(launched).toContain('--no-addons');
    expect(launched.filter((arg) => arg.startsWith('--allow-fs-read='))).toHaveLength(1);
    expect(launched.some((arg) => /^--allow-(fs-write|child-process|worker|wasi|addons)/.test(arg))).toBe(false);
  });
  itReel('refuse à l’hôte un module d’une autre empreinte que celle annoncée', async () => {
    const module = realModule();
    await expect(runOneWasm({ module, moduleSha256: 'b'.repeat(64), mode: '--capabilities' })).rejects.toThrow();
  });
  it('un module avec import fabriqué est aussi refusé par l’hôte lui-même (revérification avant instanciation)', async () => {
    const r = await run('--capabilities', undefined, fakeModule({ imports: 1 }));
    expect(r.code).toBe(71); expect(r.stdout).toBe('');
  });
  itReel('lit à travers le chemin complet de lecture (loadComponent, sonde puis lecture) : texte et pertes du binaire natif', async () => {
    const source = snapshot(readFileSync(join(fixtures, 'table.one')));
    const read = await readOneForTarget(windows, source, { expectedManifestSha256: realManifestHash() });
    expect(read.one.fidelity).toBe('F1');
    expect(read.paragraphs).toEqual(expectedOf('table').pages.flatMap((page: { blocks: { text: string }[] }) => page.blocks.map((block) => block.text)));
    await expect(readOneForTarget(windows, snapshot(readFileSync(join(fixtures, 'unsupported-ink.one'))), { expectedManifestSha256: realManifestHash() }))
      .rejects.toMatchObject({ code: 'UNSUPPORTED' });
  }, 60_000);
  itReel('copie de travail : aucun dossier privé ne subsiste après les appels', async () => {
    const before = new Set((await import('node:fs')).readdirSync(tmpdir()).filter((name) => name.startsWith('project-os-one-wasm-')));
    await run('--capabilities');
    const after = (await import('node:fs')).readdirSync(tmpdir()).filter((name) => name.startsWith('project-os-one-wasm-') && !before.has(name));
    expect(after).toEqual([]);
  });
});
