// Test-time only; the feature binary is kept outside the prepared component.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
for (let i = 0; i < args.length; i += 2) {
  if (!['--work', '--cargo', '--rustc'].includes(args[i]) || !args[i + 1]) throw new Error('Invalid arguments.');
}
if (!option('--work')) throw new Error('--work must refer to the retained successful build directory.');
const work = resolve(option('--work'));
for (const path of ['Cargo.toml', 'Cargo.lock', 'src/main.rs', 'src/limits.rs']) {
  if (!readFileSync(join(root, 'scripts/one', path)).equals(readFileSync(join(work, path)))) throw new Error(`Stale build source: ${path}`);
}
const env = { ...process.env, RUSTC: option('--rustc') ?? 'rustc', CARGO_HOME: join(work, 'cargo-home'),
  CARGO_NET_OFFLINE: 'true', CARGO_TARGET_DIR: join(work, 'target-test'),
  PROJECT_OS_ONE_TEST_BINARY: join(work, 'target-test/release', process.platform === 'win32' ? 'project-os-one.exe' : 'project-os-one') };
function run(file, argv, cwd) {
  const r = spawnSync(file, argv, { cwd, env, stdio: 'inherit', timeout: 300_000 });
  if (r.status !== 0 || r.error) process.exit(r.status ?? 1);
}
run(option('--cargo') ?? 'cargo', ['test', '--locked', '--offline', '--release', '--jobs', '2'], work);
run(option('--cargo') ?? 'cargo', ['build', '--locked', '--offline', '--release', '--jobs', '2', '--features', 'test-probes'], work);
run(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', 'tests/unit/one-component.test.ts', 'tests/unit/one-contract.test.ts'], root);
