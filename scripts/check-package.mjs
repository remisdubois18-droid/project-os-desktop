// Inspection du paquet construit (MC25-L-1, recette de l'installateur de la coordination) : le test de configuration
// de L lit `electron-builder.yml`, pas les options de la commande ni les crochets (`afterPack`…). Ce contrôle lit ce qui
// a réellement été empaqueté, après `electron-builder` :
//   1. `resources/app.asar` ne contient à sa racine que `dist/` et `package.json` (motifs `files` ; aucune dépendance
//      d'exécution) et aucune carte de source `.map` ;
//   2. aucun fichier du paquet (dans `app.asar` ou hors de lui) n'a le contenu d'un fichier de `tests/` (fichiers tiers
//      d'essai de R-44 compris) ; les fichiers de moins de 64 octets ne sont pas comparés (contenus trop communs) ;
//   3. archive complète et lisible (`dist/` et `package.json` présents, données entières), aucun lien symbolique dans le
//      dossier dépaqueté (MC26-COORD-P-4, P-8) ;
//   4. `resources/engine` (extraResources du moteur de transcription, SEC-H-3) : fichiers attendus présents et non
//      vides (modèles Whisper, VAD Silero, worker, avis de licences ; runtime sherpa-onnx exigé dans un paquet
//      Windows), aucune archive brute ni dossier `dl/` ni échantillon média de téléchargement, taille totale bornée.
// Les commandes de construction suppriment le dossier dépaqueté avant electron-builder : un dossier périmé d'une
// construction précédente n'est jamais inspecté à la place du nouveau (MC26-COORD-P-3) ; cet ordre est tenu par
// `tests/unit/dist-dossier-perime.test.ts` (MC26-COORD-P-13).
// Usage : node scripts/check-package.mjs [dossier-dépaqueté…] (par défaut : `release/*-unpacked`). Sortie 1 si refus.
import { createHash } from 'node:crypto';
import { constants, existsSync, openSync, readFileSync, readSync, closeSync, fstatSync, readdirSync, realpathSync, statSync, lstatSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIN_COMPARED = 64;
const ASAR_ROOT = new Set(['dist', 'package.json']);

// Fichiers du moteur de transcription attendus dans `resources/engine` (noms et tailles exacts :
// scripts/fetch-local-stt.mjs ; chemins `extraResources` : electron-builder.yml). Contrôle de présence seulement :
// l'empreinte sha256 de chaque modèle est déjà vérifiée au téléchargement ; à une montée de version du modèle, les
// noms sont à reprendre dans fetch-local-stt.mjs.
const ENGINE_FILES = [
  'models/whisper-small/small-encoder.int8.onnx',
  'models/whisper-small/small-decoder.int8.onnx',
  'models/whisper-small/small-tokens.txt',
  'vad/silero_vad.onnx',
  'stt-worker.js',
  'THIRD_PARTY_NOTICES.txt',
];
// Runtime sherpa-onnx embarqué par les `extraResources` propres à Windows (electron-builder.yml, clé `win:`).
const SHERPA_ADDON = 'node_modules/sherpa-onnx-win-x64/sherpa-onnx.node';
const SHERPA_MODULE = 'node_modules/sherpa-onnx-node';
const SHERPA_MODULES = new Set(['sherpa-onnx-node', 'sherpa-onnx-win-x64']);
// Reliquats de téléchargement ou d'essai qui ne doivent jamais être livrés (SEC-H-3 : `build/engine/dl/` périmé,
// archive brute et WAV de test livrés — ~640 Mio).
const ARCHIVE = /\.(tar|bz2|tbz2|gz|tgz|zip|7z|rar|part)$/i;
const MEDIA_SAMPLE = /\.(wav|mp3|ogg|flac|m4a|webm|mp4|mov)$/i;
// Borne de taille de `resources/engine` : le contenu attendu vaut ≈ 0,4 Gio (modèles ≈ 358 Mio dont décodeur
// ~250 Mio, runtime sherpa-onnx-win-x64 ≈ 23 Mio, worker) ; la borne (~2,7×) refuse un reliquat de téléchargement
// volumineux même hors `dl/` tout en laissant de la marge à une montée de version des modèles.
const ENGINE_MAX_BYTES = 1024 * 1024 * 1024;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const posix = (p) => p.split(sep).join('/');

/** Fichiers et liens symboliques d'un dossier, dans l'ordre des noms (les liens ne sont pas suivis). */
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const full = join(dir, entry.name);
    if (entry.isSymbolicLink()) yield { path: full, link: true };
    else if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield { path: full, link: false };
  }
}

/** En-tête d'une archive asar (format d'Electron) : `{ files: {...} }` et début des données. Lecture sans dépendance. */
export function readAsarHeader(path) {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(16);
    if (readSync(fd, head, 0, 16, 0) !== 16) throw new Error(`${path} : archive asar tronquée.`);
    const headerSize = head.readUInt32LE(4);
    const jsonSize = head.readUInt32LE(12);
    if (head.readUInt32LE(0) !== 4 || jsonSize + 8 > headerSize) throw new Error(`${path} : en-tête asar illisible.`);
    const json = Buffer.alloc(jsonSize);
    readSync(fd, json, 0, jsonSize, 16);
    return { header: JSON.parse(json.toString('utf8')), dataStart: 8 + headerSize };
  } finally {
    closeSync(fd);
  }
}

/** Fichiers d'une archive asar : chemin, taille, position des données (absente pour un fichier dépaqueté). */
export function listAsar(path) {
  const { header, dataStart } = readAsarHeader(path);
  const out = [];
  const visit = (node, prefix) => {
    for (const [name, child] of Object.entries(node.files ?? {})) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (child.files) visit(child, p);
      else if (child.link === undefined) out.push({ path: p, size: Number(child.size ?? 0), offset: child.unpacked ? null : dataStart + Number(child.offset ?? 0) });
    }
  };
  visit(header, '');
  return { root: Object.keys(header.files ?? {}), files: out };
}

/** Empreintes des fichiers de `tests/` (au moins MIN_COMPARED octets) : empreinte → chemin. */
export function testFingerprints(testsDir) {
  const prints = new Map();
  for (const { path: f, link } of walk(testsDir)) {
    if (link) continue;
    const buf = readFileSync(f);
    if (buf.length >= MIN_COMPARED && !prints.has(sha256(buf))) prints.set(sha256(buf), posix(relative(join(testsDir, '..'), f)));
  }
  return prints;
}

/** Constats sur un dossier dépaqueté (`release/win-unpacked`, `release/linux-unpacked`). Liste vide : paquet propre. */
export function inspectUnpacked(dir, prints) {
  const problems = [];
  const asarPath = join(dir, 'resources', 'app.asar');
  if (!existsSync(asarPath)) return [`${dir} : resources/app.asar absent (paquet incomplet ou asar désactivé).`];
  let asar;
  try {
    asar = listAsar(asarPath);
  } catch (e) {
    return [`app.asar illisible : ${e instanceof Error ? e.message : String(e)}`];
  }
  for (const name of asar.root) if (!ASAR_ROOT.has(name)) problems.push(`app.asar : entrée « ${name} » à la racine (seuls ${[...ASAR_ROOT].join(' et ')} sont attendus).`);
  for (const name of ASAR_ROOT) if (!asar.root.includes(name)) problems.push(`app.asar : « ${name} » absent de la racine (paquet incomplet).`);
  const fd = openSync(asarPath, 'r');
  try {
    for (const f of asar.files) {
      if (f.path.endsWith('.map')) problems.push(`app.asar : carte de source ${f.path}.`);
      if (f.offset === null || f.size < MIN_COMPARED) continue;
      const buf = Buffer.alloc(f.size);
      if (readSync(fd, buf, 0, f.size, f.offset) !== f.size) {
        problems.push(`app.asar : archive tronquée (données de ${f.path} incomplètes).`);
        continue;
      }
      const hit = prints.get(sha256(buf));
      if (hit) problems.push(`app.asar : ${f.path} a le contenu de ${hit}.`);
    }
  } finally {
    closeSync(fd);
  }
  // Refuse an invalid ODB inventory before the global fingerprint pass reads loose files.
  // Accepted ODB files still pass through the same testFingerprints guard as every other resource.
  const odbProblems = inspectOdbComponent(join(dir, 'resources', 'odb'));
  if (odbProblems.length) return [...problems, ...odbProblems];
  for (const { path: f, link } of walk(dir)) {
    if (link) {
      problems.push(`${posix(relative(dir, f))} : lien symbolique (non suivi ; un paquet n'en contient pas).`);
      continue;
    }
    if (f === asarPath || statSync(f).size < MIN_COMPARED) continue;
    const hit = prints.get(sha256(readFileSync(f)));
    if (hit) problems.push(`${posix(relative(dir, f))} a le contenu de ${hit}.`);
  }
  // extraResources (SEC-H-3). `win` : paquet Windows (exécutable `.exe` à la racine) — le runtime sherpa-onnx y est
  // embarqué par les extraResources de la clé `win:` et la transcription n'existe pas sans lui. Le moteur est exigé
  // dans tout paquet réel (dossier `*-unpacked`) : electron-builder échoue déjà si `build/engine` manque ; son
  // absence ici signe un contenu retiré après construction. Un dossier inspecté autrement (essai) n'est contrôlé
  // que s'il contient un `resources/engine`.
  const win = readdirSync(dir).some((n) => n.toLowerCase().endsWith('.exe'));
  problems.push(...inspectExtraResources(dir, { win, required: win || basename(dir).endsWith('-unpacked') }));
  problems.push(...inspectAccessComponent(join(dir, 'resources', 'access')));
  return problems;
}

const ODB_SOURCE = fileURLToPath(new URL('../resources/odb/', import.meta.url));
const ODB_BRIDGE = fileURLToPath(new URL('../scripts/odb/project_os_odb.py', import.meta.url));
const ODB_MIME = Buffer.from('application/vnd.oasis.opendocument.base');
const ODB_HASH = /^[a-f0-9]{64}$/;

/** Small resources only. Reject links/special files before opening; the descriptor owns the size bound. */
function readOdbResource(path, max, label) {
  let fd;
  try {
    const entry = lstatSync(path);
    if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('not regular');
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const info = fstatSync(fd);
    if (!info.isFile() || info.dev !== entry.dev || info.ino !== entry.ino) throw new Error('changed type');
    if (info.size === 0 || info.size > max) throw new Error('size');
    const bytes = Buffer.alloc(info.size + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    if (count !== info.size || fstatSync(fd).size !== info.size) throw new Error('changed size');
    return bytes.subarray(0, count);
  } catch { throw new Error(`${label} : fichier ordinaire absent, lié, modifié ou taille hors limite (1–${max} octets).`); }
  finally { if (fd !== undefined) closeSync(fd); }
}

function odbManifest(bytes) {
  const object = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const keys = (value, expected) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join(',') === [...expected].sort().join(',');
  if (!keys(object, ['protocol', 'profile', 'bridgeSha256', 'probes']) || object.protocol !== 1
    || object.profile !== 'debian13-amd64-base25.2-v1' || !keys(object.probes, ['hsqldb', 'firebird'])
    || ![object.bridgeSha256, object.probes.hsqldb, object.probes.firebird].every((value) => typeof value === 'string' && ODB_HASH.test(value))) {
    throw new Error('manifest');
  }
  return object;
}

/** ODF requires the first local ZIP entry to be the uncompressed, exact mimetype with no extra field. */
function isOdbMime(bytes) {
  if (bytes.length < 30 + 8 + ODB_MIME.length || bytes.readUInt32LE(0) !== 0x04034b50) return false;
  return (bytes.readUInt16LE(6) & ~0x0800) === 0 && bytes.readUInt16LE(8) === 0
    && bytes.readUInt32LE(18) === ODB_MIME.length && bytes.readUInt32LE(22) === ODB_MIME.length
    && bytes.readUInt16LE(26) === 8 && bytes.readUInt16LE(28) === 0
    && bytes.subarray(30, 38).equals(Buffer.from('mimetype')) && bytes.subarray(38, 38 + ODB_MIME.length).equals(ODB_MIME);
}

/** Optional ODB resources. A present component must exactly match the reviewed product source identity. */
export function inspectOdbComponent(dir, { required = false, source = false } = {}) {
  let root;
  try { root = lstatSync(dir); }
  catch (e) { return e?.code === 'ENOENT' && !required ? [] : ['odb : composant absent ou illisible.']; }
  if (!root.isDirectory() || root.isSymbolicLink()) return ['odb : dossier ordinaire attendu.'];
  const problems = [];
  const allowed = ['component.json', 'probes', ...(source ? [] : ['project_os_odb.py'])];
  try {
    for (const name of readdirSync(dir)) if (!allowed.includes(name)) problems.push(`odb/${name} : entrée inattendue.`);
    const probes = join(dir, 'probes'), st = lstatSync(probes);
    if (!st.isDirectory() || st.isSymbolicLink()) return [...problems, 'odb/probes : dossier ordinaire attendu.'];
    for (const name of readdirSync(probes)) if (!['hsqldb.odb', 'firebird.odb'].includes(name)) problems.push(`odb/probes/${name} : entrée inattendue.`);
    if (problems.length) return problems;
    const manifestBytes = readOdbResource(join(dir, 'component.json'), 16_384, 'odb/component.json');
    let manifest;
    try { manifest = odbManifest(manifestBytes); }
    catch { return ['odb/component.json : manifeste UTF-8 illisible ou identité/clé incompatible.']; }
    // The shipped manifest cannot attest to its own replacement. Compare to the repository's reviewed resource.
    const canonical = readOdbResource(join(ODB_SOURCE, 'component.json'), 16_384, 'odb : manifeste produit canonique');
    try { odbManifest(canonical); }
    catch { return ['odb : manifeste produit canonique invalide.']; }
    if (sha256(manifestBytes) !== sha256(canonical)) problems.push('odb/component.json : identité différente du manifeste produit canonique.');
    const bridge = readOdbResource(source ? ODB_BRIDGE : join(dir, 'project_os_odb.py'), 256 * 1024, 'odb/project_os_odb.py');
    if (sha256(bridge) !== manifest.bridgeSha256) problems.push('odb/project_os_odb.py : empreinte incorrecte.');
    try {
      if (new TextDecoder('utf-8', { fatal: true }).decode(bridge).includes('\0')) throw new Error('binary');
    } catch { problems.push('odb/project_os_odb.py : source UTF-8 attendue.'); }
    for (const engine of ['hsqldb', 'firebird']) {
      const bytes = readOdbResource(join(probes, `${engine}.odb`), 64 * 1024, `odb/probes/${engine}.odb`);
      if (sha256(bytes) !== manifest.probes[engine]) problems.push(`odb/probes/${engine}.odb : empreinte incorrecte.`);
      if (!isOdbMime(bytes)) problems.push(`odb/probes/${engine}.odb : signature ZIP/MIME ODB incorrecte.`);
    }
  } catch (e) { problems.push(e instanceof Error ? e.message : 'odb : composant illisible.'); }
  return problems;
}

/** Composant Access facultatif : absent = capacité indisponible ; présent = complet et vérifié. */
export function inspectAccessComponent(dir, required = false) {
  if (!existsSync(dir)) return required ? ['access : composant absent.'] : [];
  if (!lstatSync(dir).isDirectory() || lstatSync(dir).isSymbolicLink()) return ['access : dossier ordinaire attendu.'];
  const files = ['jackcess-5.0.3.jar', 'project-os-access.jar', 'component.json', 'LICENSE-2.0.txt', 'THIRD_PARTY_NOTICES.txt'];
  const problems = [];
  for (const name of readdirSync(dir)) if (!files.includes(name)) problems.push(`access/${name} : entrée inattendue.`);
  for (const name of files) {
    const path = join(dir, name);
    if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) problems.push(`access/${name} : fichier ordinaire absent.`);
    else if (statSync(path).size === 0 || statSync(path).size > (name.endsWith('.jar') ? 2_000_000 : 100_000)) problems.push(`access/${name} : taille invalide.`);
  }
  if (problems.length) return problems;
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(dir, 'component.json'), 'utf8')); }
  catch { return ['access/component.json : manifeste illisible.']; }
  const engineHash = 'e2b74b2b5bec1a0bef7673161660a6d85ed52f2815fbc51a80ed1a66ec06b6af';
  if (!manifest || manifest.protocol !== 1 || manifest.engineVersion !== '5.0.3' || manifest.javaMin !== 21 || manifest.engineSha256 !== engineHash || !/^[a-f0-9]{64}$/.test(manifest.bridgeSha256 ?? '')) return ['access/component.json : identité de composant invalide.'];
  if (sha256(readFileSync(join(dir, files[0]))) !== engineHash) problems.push('access : empreinte Jackcess incorrecte.');
  if (sha256(readFileSync(join(dir, files[1]))) !== manifest.bridgeSha256) problems.push('access : empreinte de passerelle incorrecte.');
  const license = readFileSync(join(dir, 'LICENSE-2.0.txt'), 'utf8');
  const notices = readFileSync(join(dir, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  if (!license.includes('Version 2.0, January 2004') || !license.includes('END OF TERMS AND CONDITIONS')) problems.push('access : texte Apache-2.0 incomplet.');
  if (!notices.includes('Jackcess 5.0.3') || !notices.includes('Health Market Science') || !notices.includes('James Ahlborn') || !notices.includes('Markus Spann')) problems.push('access : avis Jackcess incomplets.');
  return problems;
}

/**
 * `resources/engine` du paquet (extraResources du moteur de transcription local, SEC-H-3) :
 *   - fichiers attendus présents et non vides (ENGINE_FILES ; sur Windows aussi l'addon sherpa-onnx et le module
 *     JavaScript de liaison, embarqués par les extraResources `win:`) ;
 *   - `engine/node_modules` ne contient que les paquets sherpa-onnx attendus ;
 *   - aucun reliquat de téléchargement ou d'essai : dossier `dl/`, archive brute (`*.tar.bz2`, `*.zip`, `*.part`…),
 *     échantillon média (`*.wav`…) ;
 *   - taille totale bornée par `max` (ENGINE_MAX_BYTES par défaut).
 * `required` : le moteur est obligatoire (paquet réel) ; sinon un `resources/engine` absent n'est pas un constat,
 * mais un moteur présent est toujours contrôlé. Liste vide : conforme.
 */
export function inspectExtraResources(dir, { win = false, required = false, max = ENGINE_MAX_BYTES } = {}) {
  const problems = [];
  const engine = join(dir, 'resources', 'engine');
  if (!existsSync(engine)) {
    if (required) problems.push(`resources/engine : dossier absent — moteur de transcription local non embarqué (modèles, VAD, worker${win ? ', runtime sherpa-onnx' : ''} attendus des extraResources).`);
    return problems;
  }
  for (const rel of [...ENGINE_FILES, ...(win ? [SHERPA_ADDON] : [])]) {
    const p = join(engine, rel);
    if (!existsSync(p) || !statSync(p).isFile() || statSync(p).size === 0) problems.push(`resources/engine/${rel} : fichier absent ou vide (produit par fetch-local-stt / la construction, embarqué par extraResources).`);
  }
  if (win) {
    const mod = join(engine, SHERPA_MODULE);
    if (!existsSync(mod) || !statSync(mod).isDirectory() || !readdirSync(mod).some((n) => n.toLowerCase().endsWith('.js')))
      problems.push(`resources/engine/${SHERPA_MODULE} : module JavaScript sherpa-onnx absent ou vide (liaison de l'addon natif non embarquée).`);
  }
  const modules = join(engine, 'node_modules');
  if (existsSync(modules)) {
    for (const n of readdirSync(modules)) {
      if (!SHERPA_MODULES.has(n)) problems.push(`resources/engine/node_modules/${n} : paquet inattendu (seuls sherpa-onnx-node et sherpa-onnx-win-x64 sont embarqués).`);
    }
  }
  const junkDirs = new Set();
  // `dl/` est refusé même vide (la boucle de fichiers ci-dessous ne voit pas un dossier sans fichier).
  if (existsSync(join(engine, 'dl'))) {
    junkDirs.add('dl');
    problems.push('resources/engine/dl/ : dossier de téléchargement brut livré (reliquat à supprimer de build/engine avant la construction).');
  }
  let total = 0;
  for (const { path: f, link } of walk(engine)) {
    if (link) continue; // déjà refusé par le contrôle des liens symboliques
    total += statSync(f).size;
    const segs = posix(relative(engine, f)).split('/');
    const di = segs.slice(0, -1).findIndex((s) => s.toLowerCase() === 'dl');
    if (di >= 0) {
      const d = segs.slice(0, di + 1).join('/');
      if (!junkDirs.has(d)) {
        junkDirs.add(d);
        problems.push(`resources/engine/${d}/ : dossier de téléchargement brut livré (reliquat à supprimer de build/engine avant la construction).`);
      }
    }
    const name = segs[segs.length - 1];
    if (ARCHIVE.test(name)) problems.push(`resources/engine/${segs.join('/')} : archive ou téléchargement brut (n'appartient pas au paquet).`);
    else if (MEDIA_SAMPLE.test(name)) problems.push(`resources/engine/${segs.join('/')} : fichier média d'essai (n'appartient pas au paquet).`);
  }
  if (total > max) problems.push(`resources/engine : ${total} octets au-delà de la borne de ${max} (contenu attendu ≈ 0,4 Gio) — reliquats ou contenu superflu.`);
  return problems;
}

/**
 * Vrai si le module d'URL `moduleUrl` est le point d'entrée de `node <fichier>` (`argv1` : `process.argv[1]`, absolu).
 * Node charge le point d'entrée par son chemin réel (liens symboliques et jonctions résolus) : comparé au seul
 * `process.argv[1]`, un appel par un lien ne lançait rien et sortait en 0 (paquet accepté sans inspection). Un script
 * seulement importé (tests) ne lance ni construction ni inspection (MC26-COORD-P-13).
 */
export function isEntryPoint(moduleUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  if (pathToFileURL(argv1).href === moduleUrl) return true;
  try {
    return pathToFileURL(realpathSync(argv1)).href === moduleUrl;
  } catch {
    return false;
  }
}

if (isEntryPoint(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  let dirs = process.argv.slice(2);
  if (dirs.length === 0) {
    const release = join(root, 'release');
    dirs = existsSync(release) ? readdirSync(release).filter((n) => n.endsWith('-unpacked')).map((n) => join(release, n)) : [];
  }
  if (dirs.length === 0) {
    console.error('Aucun paquet dépaqueté à inspecter (release/*-unpacked) : construisez d’abord (npm run dist:linux ou dist:win).');
    process.exit(1);
  }
  const prints = testFingerprints(join(root, 'tests'));
  let failed = false;
  for (const dir of dirs) {
    const problems = inspectUnpacked(dir, prints);
    if (problems.length) {
      failed = true;
      console.error(`Paquet ${dir} refusé :\n- ${problems.join('\n- ')}`);
    } else console.log(`Paquet ${dir} : aucun fichier d’essai, racine de app.asar conforme (${prints.size} empreintes de tests/ comparées).`);
  }
  process.exit(failed ? 1 : 0);
}
