// Moteur Java embarqué (D-341, audit US-040 / INT-02) : un runtime Java 21 réduit (jlink), livré dans l'installateur pour que
// les lecteurs Access (Jackcess) et .mpp (MPXJ) marchent sans installer Java sur le poste.
//
// Source : Eclipse Temurin 21.0.13+9 (Adoptium), JDK officiel non modifié, archives épinglées par SHA-256. Licence : GPLv2
// avec l'exception « Classpath » : redistribution permise, textes de licence de chaque module copiés par jlink dans
// `legal/` (gardés dans le paquet). Le runtime produit ne contient que les modules utiles aux deux lecteurs.
//
//   node scripts/prepare-java.mjs                       runtime du poste de construction et runtime Windows x64
//   node scripts/prepare-java.mjs --target win32-x64    une seule cible (win32-x64 ou linux-x64)
//
// Sorties : build/java/<cible>/ (runtime + component.json). Cache des archives : build/java-dl/ (jamais livré).
// Le jlink employé est celui du JDK de l'hôte, de même version exacte que les jmods de la cible (condition de jlink).
// Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const JAVA_RUNTIME_VERSION = '21.0.13+9';
const RELEASE = 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13%2B9';
/** JDK officiels Temurin (Adoptium) ; empreintes relevées le 2026-12-15 et identiques aux fichiers `.sha256.txt` publiés. */
export const JDKS = {
  'linux-x64': { file: 'OpenJDK21U-jdk_x64_linux_hotspot_21.0.13_9.tar.gz', size: 207_858_352, sha256: 'd7f5d5cf865a2902b70ff549b97586a7d3f234e016f041ab447ea740c7d66d1c' },
  'win32-x64': { file: 'OpenJDK21U-jdk_x64_windows_hotspot_21.0.13_9.zip', size: 205_421_281, sha256: 'a4dbaa05fca4bd89d84584e58c459bd732efebb1722af80ab13c6516832004f9' },
};
/**
 * Modules gardés : relevés par jdeps sur Jackcess 5.0.3, MPXJ 16.11.0, POI 5.5.1 et leurs dépendances (java.base,
 * java.desktop, java.prefs, java.scripting, java.sql, java.xml), plus java.logging et jdk.unsupported (POI), et
 * jdk.charsets (pages de code anciennes des bases Access et des plannings).
 */
export const JAVA_MODULES = ['java.base', 'java.desktop', 'java.logging', 'java.prefs', 'java.scripting', 'java.sql', 'java.xml', 'jdk.charsets', 'jdk.unsupported'];
const JDK_DIR = 'jdk-21.0.13+9';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const remove = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5 });
const hostKey = `${process.platform}-${process.arch}`;

async function download(target) {
  const { file, size, sha256 } = JDKS[target];
  const cache = join(root, 'build', 'java-dl');
  mkdirSync(cache, { recursive: true });
  const path = join(cache, file);
  if (existsSync(path) && sha(readFileSync(path)) === sha256) return path;
  remove(path);
  const response = await fetch(`${RELEASE}/${file}`, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Téléchargement de ${file} refusé : HTTP ${response.status}`);
  const partial = `${path}.partiel`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  const bytes = readFileSync(partial);
  if (bytes.length !== size || sha(bytes) !== sha256) { remove(partial); throw new Error(`Empreinte ou taille de ${file} incorrecte : archive refusée.`); }
  renameSync(partial, path);
  return path;
}

/** Extrait l'archive dans un dossier neuf ; rend le dossier du JDK. */
function extract(archive, into) {
  mkdirSync(into, { recursive: true });
  if (archive.endsWith('.tar.gz')) execFileSync('tar', ['-xzf', archive, '-C', into], { stdio: 'inherit' });
  else if (process.platform === 'win32') execFileSync('tar', ['-xf', archive, '-C', into], { stdio: 'inherit', windowsHide: true });
  else execFileSync('unzip', ['-q', archive, '-d', into], { stdio: 'inherit' });
  const jdk = join(into, JDK_DIR);
  if (!existsSync(join(jdk, 'jmods', 'java.base.jmod'))) throw new Error(`${archive} : dossier ${JDK_DIR}/jmods introuvable.`);
  return jdk;
}

/**
 * JDK complet du poste de construction (jlink, et javac des passerelles Access et .mpp), gardé dans build/java-dl/hote :
 * le poste de construction n'a besoin d'aucun Java installé. Jamais livré.
 */
export const HOST_JDK = join(root, 'build', 'java-dl', 'hote', JDK_DIR);
export const hostJava = () => join(HOST_JDK, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
export async function ensureHostJdk() {
  if (!JDKS[hostKey]) throw new Error(`Poste de construction non pris en charge : ${hostKey} (Linux x64 ou Windows x64).`);
  if (existsSync(hostJava()) && existsSync(join(HOST_JDK, 'jmods', 'java.base.jmod'))) return HOST_JDK;
  remove(dirname(HOST_JDK));
  return extract(await download(hostKey), dirname(HOST_JDK));
}

async function prepare(target, work) {
  if (!JDKS[target]) throw new Error(`Cible inconnue : ${target} (win32-x64 ou linux-x64).`);
  const hostJdk = await ensureHostJdk();
  const targetJdk = target === hostKey ? hostJdk : extract(await download(target), work);
  const dest = join(root, 'build', 'java', target);
  const stage = `${dest}.partiel`;
  remove(stage);
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (['JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS', 'CLASSPATH'].includes(key.toUpperCase())) delete env[key];
  const jlink = join(hostJdk, 'bin', process.platform === 'win32' ? 'jlink.exe' : 'jlink');
  execFileSync(jlink, [
    '--module-path', join(targetJdk, 'jmods'), '--add-modules', JAVA_MODULES.join(','),
    '--strip-debug', '--no-header-files', '--no-man-pages', '--compress', 'zip-9', '--output', stage,
  ], { env, stdio: 'inherit', windowsHide: true });
  // jlink sous Linux relie les textes de licence communs (`legal/<module>/LICENSE` → `java.base`) par des liens
  // symboliques ; un paquet n'en contient aucun (scripts/check-package.mjs) : chaque lien devient une copie du texte.
  const dereference = (dir) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      const st = lstatSync(path);
      if (st.isSymbolicLink()) { const real = realpathSync(path); unlinkSync(path); copyFileSync(real, path); }
      else if (st.isDirectory()) dereference(path);
    }
  };
  dereference(stage);
  const exe = join(stage, 'bin', target.startsWith('win32') ? 'java.exe' : 'java');
  if (!existsSync(exe) || !existsSync(join(stage, 'legal', 'java.base'))) throw new Error('Runtime Java incomplet (exécutable ou textes de licence absents).');
  const release = readFileSync(join(stage, 'release'), 'utf8');
  if (!release.includes('JAVA_VERSION="21.0.13"')) throw new Error('Version du runtime Java inattendue.');
  // Runtime de l'hôte : lancé une fois (un code non nul lève) ; celui d'une autre cible est contrôlé à l'usage.
  if (target === hostKey) execFileSync(exe, ['-version'], { env, stdio: 'ignore', windowsHide: true });
  writeFileSync(join(stage, 'component.json'), JSON.stringify({
    protocol: 1, vendor: 'Eclipse Temurin (Adoptium)', version: JAVA_RUNTIME_VERSION, target,
    license: 'GPL-2.0-only WITH Classpath-exception-2.0', modules: JAVA_MODULES, sourceArchive: JDKS[target],
  }, null, 2) + '\n');
  remove(dest);
  renameSync(stage, dest);
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? files(join(dir, e.name)) : 1), 0);
  console.log(`Runtime Java ${JAVA_RUNTIME_VERSION} préparé : build/java/${target} (${files(dest)} fichiers, modules ${JAVA_MODULES.join(', ')}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--target');
  const targets = at > 0 ? [process.argv[at + 1]] : [...new Set([hostKey, 'win32-x64'])].filter((t) => JDKS[t]);
  const work = join(root, 'build', 'java-dl', 'extraction');
  try { for (const target of targets) { remove(work); await prepare(target, work); } }
  finally { remove(work); }
}
