// Préparation explicite du lecteur Access ; aucun téléchargement lors d'un import.
// JDK 21+ requis, compilateur et outil jar compris. Si ce n'est pas le `java` du PATH, PROJECT_OS_BUILD_JAVA le désigne
// (machine Windows hébergée : `java` y est une version plus ancienne, JAVA_HOME_21_X64 désigne le JDK 21).
// Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'build', 'access');
const filename = 'jackcess-5.0.3.jar';
const engineSha256 = 'e2b74b2b5bec1a0bef7673161660a6d85ed52f2815fbc51a80ed1a66ec06b6af';
const url = `https://repo.maven.apache.org/maven2/com/healthmarketscience/jackcess/jackcess/5.0.3/${filename}`;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const env = { ...process.env };
for (const key of Object.keys(env)) if (['JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS', 'CLASSPATH'].includes(key.toUpperCase())) delete env[key];
const java = process.env['PROJECT_OS_BUILD_JAVA'] || 'java';
const runJava = (args) => execFileSync(java, args, { cwd: root, env, timeout: 60_000, maxBuffer: 1_048_576, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// Refus explicite avant tout téléchargement, plutôt qu'une erreur de javac sur `-source 21` ou une classe introuvable.
function requireJdk21() {
  const ask = (args) => spawnSync(java, args, { cwd: root, env, timeout: 30_000, maxBuffer: 1_048_576, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const version = ask(['-version']);
  if (version.error) throw new Error(`Java introuvable (${java}) : installez un JDK 21 et désignez son java par PROJECT_OS_BUILD_JAVA.`);
  // Forme historique « 1.x » jusqu'à Java 8 (`java` par défaut de windows-2022 : "1.8.0_412" = Java 8), « 9 » et au-delà ensuite.
  const found = /(?:openjdk|java) version "(\d+)(?:\.(\d+))?/.exec(`${version.stdout}\n${version.stderr}`);
  const major = found ? Number(found[1] === '1' && found[2] !== undefined ? found[2] : found[1]) : Number.NaN;
  if (!(major >= 21)) throw new Error(`Java 21 minimum requis pour préparer le lecteur Access (${java} : ${Number.isNaN(major) ? 'version illisible' : `Java ${major}`}) ; désignez un JDK 21 par PROJECT_OS_BUILD_JAVA.`);
  const modules = ask(['--list-modules']).stdout ?? '';
  if (!/^jdk\.compiler@/m.test(modules) || !/^jdk\.jartool@/m.test(modules)) throw new Error(`${java} n'est pas un JDK complet (compilateur ou outil jar absent) : désignez un JDK 21 par PROJECT_OS_BUILD_JAVA.`);
}
// Windows (antivirus, indexeur) retient parfois quelques instants des fichiers qui viennent d'être écrits : suppression et
// renommage sont répétés de façon bornée avant d'échouer, jamais ignorés.
const remove = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5 });
async function rename(from, to) {
  for (let attempt = 1; ; attempt++) {
    try { return renameSync(from, to); }
    catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt === 5) throw error;
      await new Promise((done) => setTimeout(done, 200 * attempt));
    }
  }
}

requireJdk21();
mkdirSync(join(root, 'build'), { recursive: true });
const stage = mkdtempSync(join(root, 'build', '.access-'));
try {
  let engine;
  if (existsSync(join(dest, filename))) {
    engine = readFileSync(join(dest, filename));
    if (sha(engine) !== engineSha256) throw new Error('Jackcess existant altéré : retirer explicitement ce fichier avant de relancer.');
  } else {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
    if (!response.ok || !response.body) throw new Error(`Téléchargement Jackcess refusé : HTTP ${response.status}`);
    const parts = []; let bytes = 0;
    for await (const part of response.body) {
      bytes += part.byteLength;
      if (bytes > 2_000_000) throw new Error('Téléchargement Jackcess trop volumineux.');
      parts.push(Buffer.from(part));
    }
    engine = Buffer.concat(parts);
    if (sha(engine) !== engineSha256) throw new Error('Empreinte du téléchargement Jackcess incorrecte.');
  }
  writeFileSync(join(stage, filename), engine);
  const classes = join(stage, 'classes'); mkdirSync(classes);
  // Pas de compilation des générateurs de corpus ; annotation processing désactivé.
  const source = join(root, 'scripts', 'access', 'ProjectOsAccess.java');
  runJava(['com.sun.tools.javac.Main', '-proc:none', '-encoding', 'UTF-8', '-source', '21', '-target', '21', '-cp', join(stage, filename), '-d', classes, source]);
  const bridge = join(stage, 'project-os-access.jar');
  runJava(['sun.tools.jar.Main', '--create', '--file', bridge, '--date=2026-10-12T00:00:00Z', '-C', classes, '.']);
  remove(classes);
  writeFileSync(join(stage, 'component.json'), JSON.stringify({ protocol: 1, engineVersion: '5.0.3', engineSha256, bridgeSha256: sha(readFileSync(bridge)), javaMin: 21 }, null, 2) + '\n');
  for (const name of ['LICENSE-2.0.txt', 'THIRD_PARTY_NOTICES.txt']) copyFileSync(join(root, 'scripts', 'components', 'access', name), join(stage, name));
  // Contrôle réel avant de remplacer un composant déjà préparé.
  const probe = join(stage, 'probe'); mkdirSync(probe);
  const result = join(probe, 'result.json');
  runJava(['-Xmx128m', '-cp', [bridge, join(stage, filename)].join(process.platform === 'win32' ? ';' : ':'), 'ProjectOsAccess', 'probe', probe, result]);
  const tested = JSON.parse(readFileSync(result, 'utf8'));
  if (tested.protocol !== 1 || tested.engineVersion !== '5.0.3' || tested.probe !== true || tested.javaMajor < 21) throw new Error('La conversion témoin Access a échoué.');
  remove(probe);
  const backup = `${dest}.previous`;
  if (existsSync(backup)) throw new Error('build/access.previous existe ; conserver ou retirer ce reliquat avant de préparer le composant.');
  if (existsSync(dest)) await rename(dest, backup);
  try { await rename(stage, dest); }
  catch (error) { if (existsSync(backup)) await rename(backup, dest); throw error; }
  remove(backup);
  console.log('Lecteur Access préparé et testé : build/access (Jackcess 5.0.3, Java 21+ requis sur le poste).');
} finally { remove(stage); }
