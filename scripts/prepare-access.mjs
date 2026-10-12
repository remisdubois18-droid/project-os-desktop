// Préparation explicite du lecteur Access ; aucun téléchargement lors d'un import.
// JDK 21+ requis. Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
  rmSync(classes, { recursive: true });
  writeFileSync(join(stage, 'component.json'), JSON.stringify({ protocol: 1, engineVersion: '5.0.3', engineSha256, bridgeSha256: sha(readFileSync(bridge)), javaMin: 21 }, null, 2) + '\n');
  for (const name of ['LICENSE-2.0.txt', 'THIRD_PARTY_NOTICES.txt']) copyFileSync(join(root, 'scripts', 'components', 'access', name), join(stage, name));
  // Contrôle réel avant de remplacer un composant déjà préparé.
  const probe = join(stage, 'probe'); mkdirSync(probe);
  const result = join(probe, 'result.json');
  runJava(['-Xmx128m', '-cp', [bridge, join(stage, filename)].join(process.platform === 'win32' ? ';' : ':'), 'ProjectOsAccess', 'probe', probe, result]);
  const tested = JSON.parse(readFileSync(result, 'utf8'));
  if (tested.protocol !== 1 || tested.engineVersion !== '5.0.3' || tested.probe !== true || tested.javaMajor < 21) throw new Error('La conversion témoin Access a échoué.');
  rmSync(probe, { recursive: true });
  const backup = `${dest}.previous`;
  if (existsSync(backup)) throw new Error('build/access.previous existe ; conserver ou retirer ce reliquat avant de préparer le composant.');
  if (existsSync(dest)) renameSync(dest, backup);
  try { renameSync(stage, dest); }
  catch (error) { if (existsSync(backup)) renameSync(backup, dest); throw error; }
  rmSync(backup, { recursive: true, force: true });
  console.log('Lecteur Access préparé et testé : build/access (Jackcess 5.0.3, Java 21+ requis sur le poste).');
} finally { rmSync(stage, { recursive: true, force: true }); }
