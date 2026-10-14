/** Build-time preparation from the checked-out product and its existing locked dependencies. No download. */
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { validateManifest } from './excel-contract.mjs';
import { attestSource, outsideOutput, publishPreparedCases } from './export-publication.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2), values = Object.create(null);
let temporary;
try {
  for (let i = 0; i < args.length; i += 2) {
    if (!['--out', '--source-sha'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(values, args[i])) throw new Error();
    values[args[i]] = args[i + 1];
  }
  if (Object.keys(values).length !== 2 || !/^[0-9a-f]{40}$/.test(values['--source-sha'])) throw new Error();
  const output = outsideOutput(root, values['--out']);
  const snapshot = attestSource(root, values['--source-sha']);
  const verifiedSha = snapshot.sourceSha;
  const recheckSource = () => {
    if (JSON.stringify(attestSource(root, verifiedSha)) !== JSON.stringify(snapshot)) throw new Error();
  };
  const run = (file, argv) => execFileSync(file, argv, { cwd: root, timeout: 120000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  // Fail on absent existing dependencies, rather than npm-installing a new version.
  const compiler = await import(pathToFileURL(join(root, 'node_modules/esbuild/lib/main.js')).href);
  temporary = mkdtempSync(join(tmpdir(), 'pos-excel-preparation-'));
  const component = join(temporary, 'component');
  run(process.execPath, [join(root, 'scripts/sheetjs/prepare.mjs'), component]);
  const bundle = join(temporary, 'producer.cjs');
  await compiler.build({ entryPoints: [join(root, 'scripts/qualification/formats/prepare-excel-cases.ts')],
    outfile: bundle, bundle: true, platform: 'node', format: 'cjs', target: 'node22', logLevel: 'silent' });
  const stage = join(temporary, 'cases'); mkdirSync(stage, { mode: 0o700 });
  const { produce } = createRequire(import.meta.url)(bundle);
  const manifest = validateManifest(await produce(root, stage, component, temporary, verifiedSha));
  const published = publishPreparedCases(stage, output, manifest, recheckSource);
  process.stdout.write(JSON.stringify({ status: 'SYNTHETIC_INPUTS_PREPARED', sourceSha: verifiedSha,
    ...published, excelExecuted: false, productWindowsQualified: false }) + '\n');
} catch {
  process.stderr.write('FORMAT_SYNTHETIC_PREPARATION_FAILED\n'); process.exitCode = 3;
} finally {
  // Only our own freshly created preparation directory. Never remove a previous output or find a PID by name.
  if (temporary) { try { rmSync(temporary, { recursive: true, force: true }); } catch { process.stderr.write('FORMAT_PREPARATION_CLEANUP_FAILED\n'); process.exitCode = 3; } }
}
