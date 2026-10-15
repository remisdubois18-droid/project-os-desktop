// Build-time tool only. No downloads; exact sources and Cargo.lock are shipped in the repository.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const source = dirname(fileURLToPath(import.meta.url));
const root = resolve(source, '../..');
const component = join(root, 'scripts/components/one');
const metadata = JSON.parse(readFileSync(join(component, 'manifest-source.json'), 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
for (let i = 0; i < args.length; i += 2) {
  if (!['--work', '--cargo', '--rustc', '--out'].includes(args[i]) || !args[i + 1]) throw new Error('Invalid build arguments.');
}
const workArg = value('--work');
const work = workArg ? resolve(workArg) : mkdtempSync(join(tmpdir(), 'project-os-one-build-'));
const output = resolve(value('--out') ?? join(root, 'build/one', `${process.platform}-${process.arch}`));
const cargo = value('--cargo') ?? 'cargo';
const rustc = value('--rustc') ?? 'rustc';
const executable = process.platform === 'win32' ? 'project-os-one.exe' : 'project-os-one';
mkdirSync(work, { recursive: true });
const env = { ...process.env, RUSTC: rustc, CARGO_HOME: join(work, 'cargo-home'), CARGO_NET_OFFLINE: 'true',
  SOURCE_DATE_EPOCH: '0', RUSTFLAGS: `--remap-path-prefix=${work}=/project-os-one-build` };
function run(file, argv, options = {}) {
  const r = spawnSync(file, argv, { cwd: work, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 300_000, ...options });
  if (r.status !== 0 || r.error) throw new Error(`Build command failed (${file}): ${r.stderr ?? r.error}`);
  return r.stdout;
}
function list(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? list(path) : [path];
  });
}
try {
  for (const entry of metadata.files) {
    const bytes = readFileSync(join(component, entry.path));
    if (bytes.length !== entry.bytes || sha(bytes) !== entry.sha256) throw new Error(`Source integrity failure: ${entry.path}`);
  }
  const compiler = run(rustc, ['--version']);
  if (!compiler.startsWith(`rustc ${metadata.rustVersion} `)) throw new Error(`Rust ${metadata.rustVersion} required.`);
  const triple = run(rustc, ['-vV']).match(/^host: (.+)$/m)?.[1];
  if (!triple) throw new Error('Rust host triple missing.');
  for (const path of ['sources/onenote-parser-fa4d7a0-patched.tar.gz', 'sources/cargo-vendor-locked.tar.gz']) {
    // Sous Windows : tar fourni avec le système (bsdtar). Le `tar` du PATH peut être GNU tar (Git), qui prend « D: » pour un hôte distant.
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    run(tar, ['-xzf', join(component, path), '-C', work]);
  }
  for (const path of ['Cargo.toml', 'Cargo.lock']) cpSync(join(source, path), join(work, path));
  cpSync(join(source, 'src'), join(work, 'src'), { recursive: true });
  mkdirSync(join(work, '.cargo'), { recursive: true });
  writeFileSync(join(work, '.cargo/config.toml'), '[source.crates-io]\nreplace-with = "vendored-sources"\n[source.vendored-sources]\ndirectory = "vendor"\n');
  const build = run(cargo, ['build', '--locked', '--offline', '--release', '--jobs', '2']);
  if (build) process.stdout.write(build);
  // A prepared directory always includes a real nominal read, not only a JSON capability declaration.
  const binary = join(work, 'target/release', executable);
  const capabilities = JSON.parse(run(binary, ['--capabilities'], { timeout: 8_000 }));
  if (capabilities.protocol !== 'project-os-one/1' || capabilities.ok !== true || capabilities.osLimits.installed !== true) {
    throw new Error('Component did not attest installed quotas.');
  }
  const probe = readFileSync(join(root, 'tests/fixtures/formats/one/probe.one'));
  const expected = JSON.parse(readFileSync(join(root, 'tests/fixtures/formats/one/probe.expected.json'), 'utf8'));
  const result = JSON.parse(run(binary, ['--read-section'], { input: probe, timeout: 8_000 }));
  // Deep comparison also checks unexpected fields in nested output.
  const { isDeepStrictEqual } = await import('node:util');
  if (!isDeepStrictEqual(result, expected)) throw new Error('Real component probe differs from authored expected values.');
  if (existsSync(output) && readdirSync(output).length !== 0) throw new Error('Output directory must be empty; preserve or remove the previous component explicitly.');
  mkdirSync(output, { recursive: true });
  cpSync(binary, join(output, executable));
  cpSync(join(component, 'licenses'), join(output, 'licenses'), { recursive: true });
  cpSync(join(component, 'sources'), join(output, 'sources'), { recursive: true });
  cpSync(join(component, 'patches'), join(output, 'sources/patches'), { recursive: true });
  cpSync(join(component, 'manifest-source.json'), join(output, 'sources/manifest-source.json'));
  cpSync(join(component, 'README.md'), join(output, 'sources/README.md'));
  mkdirSync(join(output, 'sources/project-os-one'), { recursive: true });
  for (const name of ['Cargo.toml', 'Cargo.lock', 'README.md']) {
    if (existsSync(join(source, name))) cpSync(join(source, name), join(output, 'sources/project-os-one', name));
  }
  cpSync(join(source, 'src'), join(output, 'sources/project-os-one/src'), { recursive: true });
  writeFileSync(join(output, 'probe.one'), probe);
  writeFileSync(join(output, 'probe.expected.json'), JSON.stringify(expected, null, 2) + '\n');
  writeFileSync(join(output, 'sources/build.json'), JSON.stringify({
    schema: 'project-os-one-build/1', rustVersion: metadata.rustVersion, rustCompiler: compiler.trim(),
    sourceDateEpoch: 0, patches: metadata.patches, limits: capabilities.limits, osLimits: capabilities.osLimits,
    nativeControls: process.platform === 'linux' ? ['RLIMIT_AS', 'RLIMIT_CPU', 'RLIMIT_CORE=0'] :
      ['JobProcessMemory', 'JobProcessCPU', 'JobActiveProcesses=1', 'JobKillOnClose'],
    restrictions: 'Resource quotas plus DenyFs; not a complete OS filesystem/network sandbox.',
    dependencyInventory: 'sources/cargo-dependencies.json', sourceManifest: 'sources/manifest-source.json',
  }, null, 2) + '\n');
  const files = list(output).map((path) => {
    const name = relative(output, path).split('\\').join('/');
    const bytes = readFileSync(path);
    const role = name === executable ? 'binary' : name === 'probe.one' ? 'probe' :
      name === 'probe.expected.json' ? 'probe-expected' : name.startsWith('licenses/') ? 'license' : name.startsWith('sources/patches/') ? 'patch' : 'source';
    return { path: name, bytes: bytes.length, sha256: sha(bytes), role };
  });
  const manifest = { schema: 'project-os-one-component/1', protocol: 'project-os-one/1', engine: metadata.engine,
    target: { platform: process.platform, arch: process.arch, triple, qualified: metadata.qualifiedTargets.includes(`${process.platform}-${process.arch}`) },
    files };
  writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ directory: output, manifestSha256: sha(readFileSync(join(output, 'manifest.json'))),
    binaryBytes: statSync(join(output, executable)).size, files: files.length, target: manifest.target }));
} finally {
  if (!workArg) rmSync(work, { recursive: true, force: true });
}
