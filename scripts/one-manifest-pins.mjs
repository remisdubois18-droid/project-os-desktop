// Build-time identity of the optional ONE component. Runtime never accepts a pin from the environment.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  const st = lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.size < 1 || st.size > max) throw new Error('ONE : fichier ordinaire de taille bornée attendu.');
  const bytes = readFileSync(file);
  if (bytes.length !== st.size) throw new Error('ONE : fichier modifié pendant la vérification.');
  return bytes;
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
  for (const file of manifest.files) {
    const bytes = regularBytes(join(dir, file.path), 128 * 1024 * 1024);
    if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw new Error('ONE : ressource altérée.');
  }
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
