// Outil de préparation (hors construction du produit) : installe dans la chaîne Rust 1.90.0 le composant `rust-std` de
// wasm32-unknown-unknown épinglé par wasm-toolchain.json (URL officielle, taille et SHA-256 vérifiées avant toute
// extraction). C'est le seul accès au réseau de la voie WebAssembly ; `build.mjs --target wasm` reste hors ligne.
//   node scripts/one/prepare-wasm.mjs --rustc <rustc> [--archive <rust-std-…-wasm32-unknown-unknown.tar.gz>]
// `--archive` évite le téléchargement (archive obtenue autrement) ; elle subit les mêmes contrôles.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const pins = JSON.parse(readFileSync(join(here, 'wasm-toolchain.json'), 'utf8'));
const [archive] = pins.archives;
const args = process.argv.slice(2);
const options = {};
for (let i = 0; i < args.length; i += 2) {
  if (!['--rustc', '--archive'].includes(args[i]) || !args[i + 1] || args[i] in options) throw new Error('Invalid arguments.');
  options[args[i]] = args[i + 1];
}
if (!options['--rustc']) throw new Error('--rustc is required.');
if (pins.schema !== 'project-os-one-wasm-toolchain/1' || pins.archives.length !== 1 || archive.name !== 'rust-std' ||
    archive.url !== `https://static.rust-lang.org/dist/${pins.date}/${archive.archiveRoot}.tar.gz`) throw new Error('Unexpected toolchain pins.');

const rustc = resolve(options['--rustc']);
const version = spawnSync(rustc, ['--version'], { encoding: 'utf8' });
if (version.status !== 0 || !version.stdout.startsWith(`rustc ${pins.release} `)) throw new Error(`Rust ${pins.release} required.`);
const sysroot = spawnSync(rustc, ['--print', 'sysroot'], { encoding: 'utf8' }).stdout.trim();
if (!sysroot) throw new Error('Rust sysroot missing.');

let bytes;
if (options['--archive']) bytes = readFileSync(resolve(options['--archive']));
else {
  const response = await fetch(archive.url, { redirect: 'error' });
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  bytes = Buffer.from(await response.arrayBuffer());
}
if (bytes.length !== archive.bytes || createHash('sha256').update(bytes).digest('hex') !== archive.sha256) {
  throw new Error('Archive size or SHA-256 differs from the pin.');
}
const work = mkdtempSync(join(tmpdir(), 'project-os-one-wasm-std-'));
try {
  const file = join(work, 'rust-std.tar.gz');
  writeFileSync(file, bytes);
  // Sous Windows : tar fourni avec le système (bsdtar), comme build.mjs.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const extracted = spawnSync(tar, ['-xzf', file, '-C', work], { encoding: 'utf8' });
  if (extracted.status !== 0) throw new Error(`Extraction failed: ${extracted.stderr}`);
  const from = join(work, archive.archiveRoot, archive.component, 'lib/rustlib', pins.triple);
  if (!existsSync(from)) throw new Error('Component layout differs from the pin.');
  const to = join(sysroot, 'lib/rustlib', pins.triple);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log(JSON.stringify({ installed: to, sha256: archive.sha256 }));
} finally {
  rmSync(work, { recursive: true, force: true });
}
