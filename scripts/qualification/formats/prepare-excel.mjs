/** Build-time preparation from the checked-out product and its existing locked dependencies. No download. */
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, resolve, join, relative, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { digest, validateManifest } from './excel-contract.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2), values = Object.create(null);
let temporary;
try {
  for (let i = 0; i < args.length; i += 2) {
    if (!['--out', '--source-sha'].includes(args[i]) || !args[i + 1] || Object.hasOwn(values, args[i])) throw new Error();
    values[args[i]] = args[i + 1];
  }
  if (Object.keys(values).length !== 2 || !/^[0-9a-f]{40}$/.test(values['--source-sha'])) throw new Error();
  const requested = resolve(values['--out']);
  const output = join(realpathSync(dirname(requested)), basename(requested));
  const inside = relative(realpathSync(root), output);
  if (!inside || (!inside.startsWith('..' + '/') && !inside.startsWith('..' + '\\') && !isAbsolute(inside))) throw new Error();
  const run = (file, argv) => execFileSync(file, argv, { cwd: root, timeout: 120000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const verifiedSha = run('git', ['rev-parse', 'HEAD']).trim();
  if (verifiedSha !== values['--source-sha'] || run('git', ['status', '--porcelain', '--untracked-files=no']).trim()) throw new Error();
  const lockBefore = digest(readFileSync(join(root, 'package-lock.json')));
  // Fail on absent existing dependencies, rather than npm-installing a new version.
  const compiler = await import(pathToFileURL(join(root, 'node_modules/esbuild/lib/main.js')).href);
  temporary = mkdtempSync(join(tmpdir(), 'pos-excel-preparation-'));
  const component = join(temporary, 'component');
  run(process.execPath, [join(root, 'scripts/sheetjs/prepare.mjs'), component]);
  const bundle = join(temporary, 'producer.cjs');
  await compiler.build({ entryPoints: [join(root, 'scripts/qualification/formats/prepare-excel-cases.ts')],
    outfile: bundle, bundle: true, platform: 'node', format: 'cjs', target: 'node22', logLevel: 'silent' });
  mkdirSync(output, { mode: 0o700 }); // Exclusive/new directory; no deletion of an earlier attempt.
  const { produce } = createRequire(import.meta.url)(bundle);
  const manifest = validateManifest(await produce(root, output, component, temporary, verifiedSha));
  if (run('git', ['rev-parse', 'HEAD']).trim() !== verifiedSha || run('git', ['status', '--porcelain', '--untracked-files=no']).trim() ||
      digest(readFileSync(join(root, 'package-lock.json'))) !== lockBefore) throw new Error();
  const bytes = Buffer.from(JSON.stringify(manifest) + '\n');
  writeFileSync(join(output, 'manifest.json'), bytes, { flag: 'wx', mode: 0o400 });
  process.stdout.write(JSON.stringify({ status: 'SYNTHETIC_INPUTS_PREPARED', sourceSha: verifiedSha, manifestSha256: digest(bytes), cases: 3, excelExecuted: false, productWindowsQualified: false }) + '\n');
} catch {
  process.stderr.write('FORMAT_SYNTHETIC_PREPARATION_FAILED\n'); process.exitCode = 3;
} finally {
  // Only our own freshly created preparation directory. Never remove a previous output or find a PID by name.
  if (temporary) { try { rmSync(temporary, { recursive: true, force: true }); } catch { process.stderr.write('FORMAT_PREPARATION_CLEANUP_FAILED\n'); process.exitCode = 3; } }
}
