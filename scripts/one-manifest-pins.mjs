// Build-time identity of the optional ONE component. Runtime never accepts a pin from the environment.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oneLicenseProblems } from './licences-lib.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
let schemaPromise;
async function schema() {
  // Compile trusted repository code in memory; the build and reader share exactly one schema.
  schemaPromise ??= build({ entryPoints: [join(repository, 'src/core/documents/one.ts')],
    bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' })
    .then((result) => import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`))
    .then((module) => module.oneComponentManifestSchema);
  return schemaPromise;
}

function regularBytes(file, max) {
  // Bounds apply to the opened descriptor, including under concurrent path replacement.
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0));
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.size < 1 || st.size > max) throw new Error('ONE : fichier ordinaire de taille bornée attendu.');
    const bytes = Buffer.alloc(Math.min(st.size + 1, max + 1));
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    const after = fstatSync(fd);
    if (count !== st.size || after.size !== st.size || after.mtimeMs !== st.mtimeMs) throw new Error('ONE : fichier modifié pendant la vérification.');
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

export async function inspectOneComponent(directory, expectedManifestSha256) {
  const dir = resolve(directory);
  // Every directory is checked before reading; links and unexpected files are never shipped.
  const rootStat = lstatSync(dir);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('ONE : dossier ordinaire attendu.');
  const raw = regularBytes(join(dir, 'manifest.json'), 256 * 1024);
  const manifestSha256 = hash(raw);
  if (expectedManifestSha256 && manifestSha256 !== expectedManifestSha256) throw new Error('ONE : manifeste différent de l’identité construite.');
  const manifest = (await schema()).parse(JSON.parse(raw.toString('utf8')));
  const expectedFiles = new Set(['manifest.json', ...manifest.files.map((file) => file.path)]);
  const actualFiles = new Set();
  const walk = (parent, prefix = '') => {
    for (const name of readdirSync(parent)) {
      const relative = `${prefix}${name}`, file = join(parent, name), st = lstatSync(file);
      if (st.isSymbolicLink()) throw new Error('ONE : lien symbolique refusé.');
      if (st.isDirectory()) {
        if (![...expectedFiles].some((path) => path.startsWith(`${relative}/`))) throw new Error('ONE : dossier inattendu.');
        walk(file, `${relative}/`);
      } else if (st.isFile() && expectedFiles.has(relative)) actualFiles.add(relative);
      else throw new Error('ONE : ressource inattendue.');
    }
  };
  walk(dir);
  if (actualFiles.size !== expectedFiles.size) throw new Error('ONE : ressource inventoriée absente.');
  let dependencyGraph;
  for (const file of manifest.files) {
    const bytes = regularBytes(join(dir, file.path), 128 * 1024 * 1024);
    if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw new Error('ONE : ressource altérée.');
    if (file.path === 'sources/cargo-dependencies.json') dependencyGraph = JSON.parse(bytes.toString('utf8'));
  }
  const licenseProblems = oneLicenseProblems(dependencyGraph, manifest.files);
  if (licenseProblems.length) throw new Error(licenseProblems.join('\n'));
  return { manifest, manifestSha256 };
}

export async function oneManifestPins(root = repository) {
  const pins = {};
  const base = join(resolve(root), 'build', 'one');
  for (const target of ['linux-x64', 'win32-x64']) {
    const dir = join(base, target);
    try { lstatSync(dir); } catch (error) { if (error?.code === 'ENOENT') continue; throw error; }
    for (const parent of [join(resolve(root), 'build'), base]) {
      const st = lstatSync(parent);
      if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('ONE : ancre de construction invalide.');
    }
    const { manifest, manifestSha256 } = await inspectOneComponent(dir);
    if (`${manifest.target.platform}-${manifest.target.arch}` !== target) throw new Error('ONE : cible du manifeste incompatible.');
    pins[target] = manifestSha256;
  }
  return Object.freeze(pins);
}
