// Test-time only; the feature binary is kept outside the prepared component.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const seen = new Set();
for (let i = 0; i < args.length; i += 2) {
  if (!['--work', '--cargo', '--rustc', '--stage', '--report'].includes(args[i]) || !args[i + 1] || seen.has(args[i])) throw new Error('Invalid arguments.');
  seen.add(args[i]);
}
if (!option('--work')) throw new Error('--work must refer to the retained successful build directory.');
const work = resolve(option('--work'));
const stage = option('--stage') ?? 'all';
if (!['all', 'build', 'test'].includes(stage)) throw new Error('Invalid test stage.');
const report = option('--report') ? resolve(option('--report')) : undefined;
if (report && (stage === 'build' || existsSync(report))) throw new Error('A new report path is required for test execution.');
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
if (stage !== 'test') {
  run(option('--cargo') ?? 'cargo', ['test', '--locked', '--offline', '--release', '--jobs', '2'], work);
  run(option('--cargo') ?? 'cargo', ['build', '--locked', '--offline', '--release', '--jobs', '2', '--features', 'test-probes'], work);
}
if (stage !== 'build') {
  if (!existsSync(env.PROJECT_OS_ONE_TEST_BINARY)) throw new Error('The real native test binary is missing.');
  run(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run',
    'tests/unit/one-component.test.ts', 'tests/unit/one-contract.test.ts',
    ...(report ? ['--reporter=default', '--reporter=json', `--outputFile=${report}`] : [])], root);
}
