// Build-time tool only. No downloads; exact sources and Cargo.lock are shipped in the repository.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { applyPatchFile } from './apply-patch.mjs';

const source = dirname(fileURLToPath(import.meta.url));
const root = resolve(source, '../..');
const component = join(root, 'scripts/components/one');
const metadata = JSON.parse(readFileSync(join(component, 'manifest-source.json'), 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
for (let i = 0; i < args.length; i += 2) {
  if (!['--work', '--cargo', '--rustc', '--out', '--target'].includes(args[i]) || !args[i + 1]) throw new Error('Invalid build arguments.');
}
// `--target wasm` : module WebAssembly sans import (Windows, décision D-57) ; sinon binaire natif de la plateforme.
const kind = value('--target') ?? 'native';
if (!['native', 'wasm'].includes(kind)) throw new Error('Invalid build arguments.');
const wasm = kind === 'wasm';
const WASM_MEMORY_BYTES = 512 * 1024 * 1024;
const workArg = value('--work');
const work = workArg ? resolve(workArg) : mkdtempSync(join(tmpdir(), 'project-os-one-build-'));
const output = resolve(value('--out') ?? join(root, 'build/one', wasm ? 'win32-x64' : `${process.platform}-${process.arch}`));
const cargo = value('--cargo') ?? 'cargo';
const rustc = value('--rustc') ?? 'rustc';
const executable = wasm ? 'project-os-one.wasm' : process.platform === 'win32' ? 'project-os-one.exe' : 'project-os-one';
mkdirSync(work, { recursive: true });
const wasmFlags = wasm ? ` -C link-arg=--max-memory=${WASM_MEMORY_BYTES} -C link-arg=-zstack-size=8388608` : '';
const env = { ...process.env, RUSTC: rustc, CARGO_HOME: join(work, 'cargo-home'), CARGO_NET_OFFLINE: 'true',
  SOURCE_DATE_EPOCH: '0', RUSTFLAGS: `--remap-path-prefix=${work}=/project-os-one-build${wasmFlags}` };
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
  // Correctifs du parseur appliqués à la source effective (empreintes avant/après vérifiées, aucun outil externe).
  for (const entry of metadata.patches.filter((patch) => patch.stage === 'build')) {
    applyPatchFile(readFileSync(join(component, entry.path), 'utf8'), entry, join(work, 'engine'));
  }
  if (wasm) {
    const libdir = run(rustc, ['--print', 'target-libdir', '--target', 'wasm32-unknown-unknown']).trim();
    if (!existsSync(libdir)) throw new Error('Rust target wasm32-unknown-unknown missing: run scripts/one/prepare-wasm.mjs first.');
    for (const path of ['Cargo.toml', 'Cargo.lock']) cpSync(join(source, 'wasm', path), join(work, path));
    cpSync(join(source, 'src'), join(work, 'src'), { recursive: true });
    cpSync(join(source, 'wasm/wasm_lib.rs'), join(work, 'src/wasm_lib.rs'));
  } else {
    for (const path of ['Cargo.toml', 'Cargo.lock']) cpSync(join(source, path), join(work, path));
    cpSync(join(source, 'src'), join(work, 'src'), { recursive: true });
  }
  mkdirSync(join(work, '.cargo'), { recursive: true });
  writeFileSync(join(work, '.cargo/config.toml'), '[source.crates-io]\nreplace-with = "vendored-sources"\n[source.vendored-sources]\ndirectory = "vendor"\n');
  const build = run(cargo, ['build', '--locked', '--offline', '--release', '--jobs', '2', ...(wasm ? ['--target', 'wasm32-unknown-unknown'] : [])]);
  if (build) process.stdout.write(build);
  // A prepared directory always includes a real nominal read, not only a JSON capability declaration.
  const binary = wasm ? join(work, 'target/wasm32-unknown-unknown/release/project_os_one_wasm.wasm') : join(work, 'target/release', executable);
  const probe = readFileSync(join(root, 'tests/fixtures/formats/one/probe.one'));
  const expected = JSON.parse(readFileSync(join(root, 'tests/fixtures/formats/one/probe.expected.json'), 'utf8'));
  let capabilities, result;
  if (wasm) {
    // Même séquence que l'hôte : aucun import, plafond de mémoire atteint, sonde réelle rendue par le module instancié.
    const module = new WebAssembly.Module(readFileSync(binary));
    if (WebAssembly.Module.imports(module).length !== 0) throw new Error('The WebAssembly module must declare no import.');
    const call = (name, bytes) => {
      const { exports } = new WebAssembly.Instance(module, {});
      if (bytes) { const at = exports.po_alloc(bytes.length); new Uint8Array(exports.memory.buffer, at, bytes.length).set(bytes); }
      const length = exports[name]();
      return JSON.parse(Buffer.from(new Uint8Array(exports.memory.buffer, exports.po_out_ptr(), length)).toString('utf8'));
    };
    const { exports } = new WebAssembly.Instance(module, {});
    const grown = (pages) => { try { exports.memory.grow(pages); return true; } catch { return false; } };
    if (grown(WASM_MEMORY_BYTES / 65536) || !grown(1)) throw new Error('The WebAssembly memory ceiling is not 512 MiB.');
    capabilities = call('po_capabilities');
    result = call('po_read_section', probe);
  } else {
    capabilities = JSON.parse(run(binary, ['--capabilities'], { timeout: 8_000 }));
    result = JSON.parse(run(binary, ['--read-section'], { input: probe, timeout: 8_000 }));
  }
  if (capabilities.protocol !== 'project-os-one/1' || capabilities.ok !== true || capabilities.osLimits.installed !== true) {
    throw new Error('Component did not attest installed quotas.');
  }
  // Deep comparison also checks unexpected fields in nested output.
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
  if (wasm) {
    mkdirSync(join(output, 'sources/project-os-one-wasm/src'), { recursive: true });
    for (const name of ['Cargo.toml', 'Cargo.lock']) cpSync(join(source, 'wasm', name), join(output, 'sources/project-os-one-wasm', name));
    cpSync(join(source, 'wasm/wasm_lib.rs'), join(output, 'sources/project-os-one-wasm/src/wasm_lib.rs'));
    cpSync(join(source, 'wasm-toolchain.json'), join(output, 'sources/wasm-toolchain.json'));
  }
  writeFileSync(join(output, 'probe.one'), probe);
  writeFileSync(join(output, 'probe.expected.json'), JSON.stringify(expected, null, 2) + '\n');
  writeFileSync(join(output, 'sources/build.json'), JSON.stringify({
    schema: 'project-os-one-build/1', rustVersion: metadata.rustVersion, rustCompiler: compiler.trim(),
    sourceDateEpoch: 0, patches: metadata.patches, limits: capabilities.limits, osLimits: capabilities.osLimits,
    nativeControls: wasm ? [`WasmMemoryMax=${WASM_MEMORY_BYTES}`, 'WasmImports=0', 'HostTimeout', 'HostSeparateProcess'] :
      process.platform === 'linux' ? ['RLIMIT_AS', 'RLIMIT_CPU', 'RLIMIT_CORE=0'] :
      ['JobProcessMemory', 'JobProcessCPU', 'JobActiveProcesses=1', 'JobKillOnClose'],
    restrictions: wasm ? 'WebAssembly module without any import; memory ceiling inside the module, time ceiling by the host; the WebAssembly engine is not an operating-system boundary.' :
      'Resource quotas plus DenyFs; not a complete OS filesystem/network sandbox.',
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
    target: wasm ? { platform: 'win32', arch: 'x64', triple: 'wasm32-unknown-unknown', qualified: metadata.wasmQualifiedTargets.includes('win32-x64') } :
      { platform: process.platform, arch: process.arch, triple, qualified: metadata.qualifiedTargets.includes(`${process.platform}-${process.arch}`) },
    files };
  writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ directory: output, manifestSha256: sha(readFileSync(join(output, 'manifest.json'))),
    binaryBytes: statSync(join(output, executable)).size, files: files.length, target: manifest.target }));
} finally {
  if (!workArg) rmSync(work, { recursive: true, force: true });
}
