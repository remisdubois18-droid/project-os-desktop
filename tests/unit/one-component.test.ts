import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ONE_ENGINE_REVISION, ONE_LIMITS, oneCapabilitiesSchema, oneComponentManifestSchema, oneReadResultSchema } from '../../src/core/documents/one';

const root = join(__dirname, '../..');
const fixtures = join(root, 'tests/fixtures/formats/one');
const directory = process.env.PROJECT_OS_ONE_COMPONENT ?? join(root, 'build/one', `${process.platform}-${process.arch}`);
const binary = join(directory, process.platform === 'win32' ? 'project-os-one.exe' : 'project-os-one');
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
function run(input: Buffer, args = ['--read-section'], executable = binary) {
  return spawnSync(executable, args, { input, timeout: ONE_LIMITS.timeoutMs, maxBuffer: ONE_LIMITS.outputBytes + 1 });
}
function json(name: string) { return JSON.parse(readFileSync(join(fixtures, name), 'utf8')); }
function observation(name: 'memory' | 'cpu' | 'child', value: unknown) {
  const output = process.env.PROJECT_OS_ONE_NATIVE_OBSERVATIONS;
  if (output) writeFileSync(join(output, `${name}.json`), JSON.stringify(value) + '\n', { flag: 'wx' });
}

describe('recette Windows : entrées et preuves fermées, sans simulation de qualification native', () => {
  const moduleUrl = pathToFileURL(join(root, 'scripts/one/qualify-windows.mjs')).href;
  it('borne les archives officielles et refuse paramètres répétés ou inconnus', async () => {
    const { toolchainSchema, parseArguments } = await import(moduleUrl);
    const metadata = JSON.parse(readFileSync(join(root, 'scripts/one/windows-toolchain.json'), 'utf8'));
    expect(toolchainSchema.safeParse(metadata).success).toBe(true);
    for (const change of [
      (v: typeof metadata) => { v.archives[0].url = v.archives[0].url.replace('static.rust-lang.org', 'example.invalid'); },
      (v: typeof metadata) => { v.archives[0].archiveRoot = '../rustc'; },
      (v: typeof metadata) => { v.archives[1] = v.archives[0]; },
      (v: typeof metadata) => { v.extra = 'not allowed'; },
    ]) {
      const invalid = structuredClone(metadata); change(invalid);
      expect(toolchainSchema.safeParse(invalid).success).toBe(false);
    }
    expect(parseArguments(['--validate-toolchain', 'pins.json'])).toEqual({ '--validate-toolchain': 'pins.json' });
    for (const args of [['--validate-toolchain', 'a', '--validate-toolchain', 'b'], ['--unknown', 'a'], ['--work'],
      ['--validate-toolchain', 'a', '--work', 'b']]) expect(() => parseArguments(args)).toThrow();
  });
  it('aucun skip, compteur manquant ou groupe absent ne peut valider le rapport natif', async () => {
    const { summarizeNativeTests } = await import(moduleUrl);
    const component = Array.from({ length: 25 }, (_, index) => ({ status: 'passed', title: `schema witness ${index}` }));
    component[0]!.title = 'le Job Windows empêche réellement le descendant du même exécutable';
    component[1]!.title = 'le noyau arrête le dépassement mémoire et CPU réellement tenté';
    const raw = { success: true, numTotalTests: 31, numPassedTests: 31, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
      testResults: [ { name: '/synthetic/one-component.test.ts', status: 'passed', assertionResults: component },
        { name: '/synthetic/one-contract.test.ts', status: 'passed', assertionResults: Array.from({ length: 6 }, () => ({ status: 'passed' })) } ] };
    // This validates only the report parser. The real recipe generates the report itself on Windows.
    expect(summarizeNativeTests(raw)).toEqual({ passed: 31, failed: 0, skipped: 0, suites: 2 });
    for (const change of [
      (v: typeof raw) => { v.numPendingTests = 1; }, (v: typeof raw) => { v.numPassedTests = 30; },
      (v: typeof raw) => { v.testResults.pop(); },
      (v: typeof raw) => { v.testResults[0]!.assertionResults[0]!.status = 'pending'; },
      (v: typeof raw) => { v.testResults[0]!.name = '/synthetic/other.test.ts'; },
    ]) { const invalid = structuredClone(raw); change(invalid); expect(() => summarizeNativeTests(invalid)).toThrow(); }
  });
  it('le rapport ne peut déclarer Windows qualifié ou un diagnostic incomplet sans preuves natives', async () => {
    const { qualificationSchema } = await import(moduleUrl);
    const failed = { schema: 'project-os-one-windows-qualification/1', status: 'FAILED', sourceSha: 'a'.repeat(40),
      executionContext: 'runner-diagnostic', productWindowsQualified: false, reasons: ['WINDOWS_X64_REQUIRED'],
      component: null, tests: null, capabilities: null, native: null };
    expect(qualificationSchema.safeParse(failed).success).toBe(true);
    for (const change of [{ status: 'CLI_WINDOWS_PASSED' }, { productWindowsQualified: true },
      { executionContext: 'standard-account' }, { status: 'INCOMPLETE' }, { native: { parentTimeout: true } }, { secret: 'absent' }]) {
      expect(qualificationSchema.safeParse({ ...failed, ...change }).success).toBe(false);
    }
  });
});

// An optional component absent from a checkout is explicitly skipped. Qualification
// requires running this group with the real prepared executable, never a substitute.
describe.skipIf(!existsSync(binary))('composant ONE natif réellement préparé', () => {
  it('respecte le manifeste central et toutes les empreintes de distribution', () => {
    const manifest = oneComponentManifestSchema.parse(JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8')));
    expect(manifest.target.platform).toBe(process.platform);
    expect(manifest.target.arch).toBe(process.arch);
    for (const file of manifest.files) {
      const bytes = readFileSync(join(directory, file.path));
      expect(bytes.length, file.path).toBe(file.bytes);
      expect(sha(bytes), file.path).toBe(file.sha256);
    }
    const graph = JSON.parse(readFileSync(join(directory, 'sources/cargo-dependencies.json'), 'utf8'));
    expect(graph.schema).toBe('project-os-one-dependencies/1');
    const mpl = graph.packages.filter((p: { license: string }) => p.license.includes('MPL'));
    expect(mpl.map((p: { name: string }) => p.name).sort()).toEqual(['onenote_parser', 'onenote_parser-macros']);
    for (const p of mpl) {
      expect(p.version).toBe('2.0.0');
      expect(p.revision).toBe(ONE_ENGINE_REVISION);
      expect(p.sha256).toBe('52b709fdf18d7d28a2fcdf2ce9a72593b483dbb589ee3ba31d74e4b2c84ff6ca');
      expect(sha(readFileSync(join(directory, p.archive)))).toBe(p.sha256);
    }
    for (const p of graph.packages) {
      expect(p.notices.length, p.name).toBeGreaterThan(0);
      for (const notice of p.notices) expect(statSync(join(directory, notice)).size, notice).toBeGreaterThan(0);
    }
    const witnesses = json('generated-manifest.json') as { file: string; bytes: number; sha256: string }[];
    expect(witnesses).toHaveLength(7);
    for (const witness of witnesses) {
      const bytes = readFileSync(join(fixtures, witness.file));
      expect(bytes.length, witness.file).toBe(witness.bytes);
      expect(sha(bytes), witness.file).toBe(witness.sha256);
    }
  });

  it('atteste les quotas effectivement installés avant la lecture', () => {
    const r = run(Buffer.alloc(0), ['--capabilities']);
    expect(r.status).toBe(0); expect(r.stderr.toString()).toBe('');
    const caps = oneCapabilitiesSchema.parse(JSON.parse(r.stdout.toString()));
    expect(caps.osLimits.installed).toBe(true);
    expect(caps.osLimits.memoryBytes).toBeGreaterThan(0);
    expect(caps.osLimits.memoryBytes).toBeLessThanOrEqual(ONE_LIMITS.memoryBytes);
    expect(caps.osLimits.kind).toBe(process.platform === 'linux' ? 'posix-rlimit' : 'windows-job-object');
  });

  it.each(['probe', 'multipage', 'table', 'page-levels', 'unsupported-ink', 'unsupported-unknown', 'unsupported-warning'])(
    'lit le vrai binaire %s avec résultat exact et source intacte', (name) => {
      const path = join(fixtures, `${name}.one`);
      const bytes = readFileSync(path); const before = sha(bytes);
      const expected = oneReadResultSchema.parse(json(`${name}.expected.json`));
      const result = run(bytes);
      expect(result.error).toBeUndefined(); expect(result.signal).toBeNull();
      expect(result.status).toBe(expected.ok ? 0 : 2);
      expect(result.stderr.toString()).toBe('');
      expect(oneReadResultSchema.parse(JSON.parse(result.stdout.toString()))).toEqual(expected);
      expect(sha(readFileSync(path))).toBe(before);
    });

  it('valide également les octets et attendus de la sonde réellement distribuée', () => {
    const input = readFileSync(join(directory, 'probe.one'));
    const expected = JSON.parse(readFileSync(join(directory, 'probe.expected.json'), 'utf8'));
    expect(JSON.parse(run(input).stdout.toString())).toEqual(oneReadResultSchema.parse(expected));
  });

  it('refuse les entrées vides, tronquées et fausses sans page ni diagnostic libre', () => {
    const valid = readFileSync(join(fixtures, 'probe.one'));
    for (const bytes of [Buffer.alloc(0), Buffer.from('not a section'), valid.subarray(0, 16), valid.subarray(0, 1023), valid.subarray(0, valid.length - 20)]) {
      const r = run(bytes);
      expect(r.status).toBe(2); expect(r.stderr.toString()).toBe('');
      expect(JSON.parse(r.stdout.toString())).toEqual({ protocol: 'project-os-one/1', ok: false,
        error: { code: 'UNREADABLE_OR_UNSUPPORTED_SECTION' }, losses: [] });
    }
  });

  it('le FileNode de taille invalide ne peut pas imprimer son Debug avant le JSON', () => {
    const bytes = Buffer.from(readFileSync(join(fixtures, 'probe.one')));
    const node = Number(bytes.readBigUInt64LE(172)) + 16;
    bytes.writeUInt32LE(bytes.readUInt32LE(node) + (1 << 10), node);
    const r = run(bytes);
    expect(r.status).toBe(2); expect(r.stderr.toString()).toBe('');
    expect(JSON.parse(r.stdout.toString())).toEqual({ protocol: 'project-os-one/1', ok: false,
      error: { code: 'UNREADABLE_OR_UNSUPPORTED_SECTION' }, losses: [] });
    expect(r.stdout.toString().split('\n').filter(Boolean)).toHaveLength(1);
  });

  it('borne stdin à 16 Mio et refuse les options réservées aux essais', () => {
    const r = run(Buffer.alloc(ONE_LIMITS.inputBytes + 1, 65));
    expect(r.status).toBe(2);
    expect(JSON.parse(r.stdout.toString()).error.code).toBe('INPUT_LIMIT');
    for (const args of [['--test-memory'], ['--test-cpu'], ['--test-child'], ['--test-read', 'pages', '0'], ['filename.one']]) {
      const result = run(Buffer.alloc(0), args);
      expect(result.status).toBe(64); expect(result.stdout.length).toBe(0); expect(result.stderr.length).toBe(0);
    }
  });
});

const testBinary = process.env.PROJECT_OS_ONE_TEST_BINARY;
describe.skipIf(!testBinary)('mêmes chemins du moteur avec plafonds réduits, binaire de test séparé', () => {
  it.skipIf(process.platform !== 'win32')('le Job Windows empêche réellement le descendant du même exécutable', () => {
    const positive = run(Buffer.alloc(0), ['--capabilities'], testBinary);
    expect(positive.error).toBeUndefined(); expect(positive.status).toBe(0);
    expect(oneCapabilitiesSchema.parse(JSON.parse(positive.stdout.toString())).osLimits.kind).toBe('windows-job-object');
    const r = run(Buffer.alloc(0), ['--test-child'], testBinary);
    expect(r.error).toBeUndefined(); expect(r.signal).toBeNull(); expect(r.status).toBe(0);
    expect(r.stderr.length).toBe(0);
    const result = JSON.parse(r.stdout.toString());
    expect(Object.keys(result).sort()).toEqual(['child', 'ok', 'protocol']);
    expect(result.protocol).toBe('project-os-one-test-child/1'); expect(result.ok).toBe(true);
    expect(Object.keys(result.child).sort()).toEqual(['created', 'errorCode', 'exitCode', 'stderrBytes', 'stdoutBytes', 'succeeded']);
    expect(result.child.succeeded).toBe(false); expect(result.child.stdoutBytes).toBe(0);
    expect(result.child.stderrBytes).toBe(0);
    if (result.child.created) {
      expect(result.child.errorCode).toBeNull(); expect(Number.isInteger(result.child.exitCode)).toBe(true);
      expect(result.child.exitCode).not.toBe(0);
    } else {
      expect(result.child.exitCode).toBeNull();
      expect(Number.isInteger(result.child.errorCode)).toBe(true);
      expect(result.child.errorCode).toBeGreaterThan(0);
    }
    observation('child', result.child);
  });
  it.each([
    ['input', 16, 'INPUT_LIMIT'], ['pages', 1, 'PAGE_LIMIT'], ['blocks', 1, 'BLOCK_LIMIT'],
    ['text', 2, 'TEXT_LIMIT'], ['depth', 0, 'DEPTH_LIMIT'], ['nodes', 1, 'NODE_LIMIT'],
    ['output', 256, 'OUTPUT_LIMIT'],
  ] as const)('refuse atomiquement le plafond %s', (kind, value, code) => {
    const r = run(readFileSync(join(fixtures, 'multipage.one')), ['--test-read', kind, String(value)], testBinary);
    expect(r.status).toBe(2); expect(r.stderr.toString()).toBe('');
    expect(JSON.parse(r.stdout.toString())).toEqual({ protocol: 'project-os-one/1', ok: false, error: { code }, losses: [] });
  });
  it('le noyau arrête le dépassement mémoire et CPU réellement tenté', () => {
    for (const argument of ['--test-memory', '--test-cpu']) {
      const before = Date.now(); const r = run(Buffer.alloc(0), [argument], testBinary);
      // Diagnostic (run Windows 38794740832 : quota CPU non observé avant la borne parente de 8 s) : sur dépassement, une
      // seconde observation, plus longue, dit si et quand le noyau arrête le processus. Elle n'assouplit rien : l'essai échoue.
      let observed = '';
      if (r.error) {
        const longer = Date.now(); const again = spawnSync(testBinary!, [argument], { input: Buffer.alloc(0), timeout: 30_000 });
        observed = again.error ? ' ; observation prolongée : toujours actif après 30 s'
          : ` ; observation prolongée : arrêté après ${Date.now() - longer} ms (code ${String(again.status)}, signal ${String(again.signal)})`;
      }
      expect(r.error, `pas un timeout parent simulant un quota natif${observed}`).toBeUndefined();
      expect(r.signal ?? r.status).not.toBe(0); expect(r.stdout.length).toBe(0);
      const elapsedMs = Date.now() - before;
      expect(elapsedMs).toBeLessThan(ONE_LIMITS.timeoutMs);
      observation(argument === '--test-memory' ? 'memory' : 'cpu', {
        exitCode: r.status, signal: r.signal, elapsedMs, parentTimeout: false, stdoutBytes: r.stdout.length,
      });
    }
  }, 60_000);
});
