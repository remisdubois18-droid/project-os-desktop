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
import { COMPONENTS_FILE, NOTICES_FILE, componentsListProblems, declaredPaths } from './composants-livres.mjs';
import { PINS_FILE, pinsProblems } from './empreintes-composants.mjs';
import { inspectOneComponent, oneManifestPins } from './one-manifest-pins.mjs';
import { MODEL_FILES, SHERPA_WINDOWS } from './fetch-local-stt.mjs';

const MIN_COMPARED = 64;
const ASAR_ROOT = new Set(['dist', 'package.json']);
const verifiedFormatFiles = new Map();

// Fichiers du moteur de transcription attendus dans `resources/engine` (chemins `extraResources` : electron-builder.yml).
// Installateur allégé (D-334) : le modèle Whisper n'est plus livré, il est téléchargé au premier usage ou copié depuis
// un dossier (`src/backend/modules/providers/localModel.ts`, empreintes de `LOCAL_STT_MODEL_MANIFEST`). Un dossier
// `models/` dans le paquet est donc refusé (contenu exclu par le filtre d'electron-builder, ≈ 358 Mio).
const ENGINE_FILES = ['vad/silero_vad.onnx', 'voices/pyannote-segmentation-3-0.int8.onnx', 'voices/wespeaker-voxceleb-resnet34-lm.onnx', 'stt-worker.js', 'THIRD_PARTY_NOTICES.txt'];
// Runtime sherpa-onnx embarqué par les `extraResources` propres à Windows (electron-builder.yml, clé `win:`).
const SHERPA_ADDON = 'node_modules/sherpa-onnx-win-x64/sherpa-onnx.node';
const SHERPA_MODULE = 'node_modules/sherpa-onnx-node';
const SHERPA_MODULES = new Set(['sherpa-onnx-node', 'sherpa-onnx-win-x64']);
// Reliquats de téléchargement ou d'essai qui ne doivent jamais être livrés (SEC-H-3 : `build/engine/dl/` périmé,
// archive brute et WAV de test livrés — ~640 Mio).
const ARCHIVE = /\.(tar|bz2|tbz2|gz|tgz|zip|7z|rar|part)$/i;
const MEDIA_SAMPLE = /\.(wav|mp3|ogg|flac|m4a|webm|mp4|mov)$/i;
// Borne de taille de `resources/engine` : sans modèle (D-334), le contenu attendu vaut ≈ 52 Mio (runtime
// sherpa-onnx-win-x64 ≈ 23 Mio, voix 27 Mio (D-1073), VAD 0,6 Mio, worker) ; la borne refuse un modèle ou un reliquat glissé hors `models/`.
const ENGINE_MAX_BYTES = 128 * 1024 * 1024;
// Installateur complet (D-334, choix du propriétaire du 2026-12-15 : deux installateurs) : modèle exigé, tailles et
// empreintes de `MODEL_FILES` (scripts/fetch-local-stt.mjs, identiques à LOCAL_STT_MODEL_MANIFEST) ; borne relevée.
const ENGINE_COMPLETE_MAX_BYTES = 512 * 1024 * 1024;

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
  let fd;
  try { fd = openSync(asarPath, 'r'); } catch { return [`${dir} : resources/app.asar absent (paquet incomplet ou asar désactivé).`]; }
  let asar;
  try {
    asar = listAsar(asarPath);
  } catch (e) {
    closeSync(fd);
    return [`app.asar illisible : ${e instanceof Error ? e.message : String(e)}`];
  }
  for (const name of asar.root) if (!ASAR_ROOT.has(name)) problems.push(`app.asar : entrée « ${name} » à la racine (seuls ${[...ASAR_ROOT].join(' et ')} sont attendus).`);
  for (const name of ASAR_ROOT) if (!asar.root.includes(name)) problems.push(`app.asar : « ${name} » absent de la racine (paquet incomplet).`);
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
  const mppTexts = approvedMppTexts(dir);
  for (const { path: f, link } of walk(dir)) {
    if (link) {
      problems.push(`${posix(relative(dir, f))} : lien symbolique (non suivi ; un paquet n'en contient pas).`);
      continue;
    }
    if (f === asarPath) continue;
    const bytes = readFileSync(f);
    if (bytes.length < MIN_COMPARED) continue;
    const print = sha256(bytes);
    const hit = prints.get(print);
    if (hit && mppTexts.get(f) !== print && verifiedFormatFiles.get(resolvePackageDir(dir))?.get(f) !== print) problems.push(`${posix(relative(dir, f))} a le contenu de ${hit}.`);
  }
  // extraResources (SEC-H-3). `win` : paquet Windows (exécutable `.exe` à la racine) — le runtime sherpa-onnx y est
  // embarqué par les extraResources de la clé `win:` et la transcription n'existe pas sans lui. Le moteur est exigé
  // dans tout paquet réel (dossier `*-unpacked`) : electron-builder échoue déjà si `build/engine` manque ; son
  // absence ici signe un contenu retiré après construction. Un dossier inspecté autrement (essai) n'est contrôlé
  // que s'il contient un `resources/engine`.
  const win = readdirSync(dir).some((n) => n.toLowerCase().endsWith('.exe'));
  problems.push(...inspectExtraResources(dir, { win, required: win || basename(dir).endsWith('-unpacked'), model: isCompleteBuild() ? 'required' : 'absent' }));
  if (win) problems.push(...inspectSherpaLibrary(join(dir, 'resources', 'engine')));
  problems.push(...inspectAccessComponent(join(dir, 'resources', 'access'), win));
  problems.push(...inspectJavaComponent(join(dir, 'resources', 'java'), { win, required: win }));
  problems.push(...inspectMppComponent(join(dir, 'resources', 'mpp'), win));
  problems.push(...inspectFreeSoftwareNotice(join(dir, 'resources'), win));
  problems.push(...inspectProductLicence(join(dir, 'resources'), win || basename(dir).endsWith('-unpacked')));
  problems.push(...inspectSqliteComponent(join(dir, 'resources', 'sqlite'), win ? 'win32-x64.node' : 'linux-x64.node', win || basename(dir).endsWith('-unpacked')));
  problems.push(...inspectKoffiComponent(join(dir, 'resources', 'koffi'), win));
  problems.push(...inspectFuses(dir, basename(dir).endsWith('-unpacked')));
  return problems;
}

/**
 * Module natif koffi (D-749) : seul fichier de `resources/koffi`, dans un paquet Windows seulement (`required`), identique à celui du paquet npm
 * installé. Sans lui, un proxy qui demande le compte Windows ne laisse pas passer Project OS.
 */
export function inspectKoffiComponent(root, required) {
  const expected = 'win32-x64.node';
  if (!existsSync(root)) return required ? ['resources/koffi : dossier absent (identification de Windows auprès d’un proxy non embarquée).'] : [];
  if (!required) return ['resources/koffi : inattendu hors d’un paquet Windows.'];
  const names = readdirSync(root);
  const problems = names.filter((n) => n !== expected).map((n) => `resources/koffi/${n} : fichier inattendu (seul ${expected} est embarqué).`);
  if (!names.includes(expected)) return [...problems, `resources/koffi/${expected} : module absent.`];
  const source = fileURLToPath(new URL('../node_modules/@koromix/koffi-win32-x64/win32_x64/koffi.node', import.meta.url));
  if (existsSync(source) && sha256(readFileSync(join(root, expected))) !== sha256(readFileSync(source))) problems.push(`resources/koffi/${expected} : contenu différent du module du paquet npm installé.`);
  return problems;
}

/**
 * Module natif de SQLite chiffrant (D-315, `electron-builder.yml`, chargé par `src/main/main.ts`) : `resources/sqlite`
 * ne contient que le module de la plateforme du paquet, identique octet pour octet à celui du paquet npm installé
 * (`better-sqlite3-multiple-ciphers`, version figée dans `package.json`). Sans lui, aucun espace ne s'ouvre.
 * `required` : paquet réel ; sinon un dossier absent n'est pas un constat.
 */
export function inspectSqliteComponent(root, expected, required) {
  if (!existsSync(root)) return required ? [`resources/sqlite : dossier absent (module SQLite chiffrant non embarqué, aucun espace ne s'ouvrirait).`] : [];
  const problems = [];
  const names = readdirSync(root);
  for (const n of names) if (n !== expected) problems.push(`resources/sqlite/${n} : fichier inattendu (seul ${expected} est embarqué).`);
  if (!names.includes(expected)) return [...problems, `resources/sqlite/${expected} : module absent.`];
  const source = fileURLToPath(new URL(`../node_modules/better-sqlite3-multiple-ciphers/prebuilds/${expected}`, import.meta.url));
  if (existsSync(source) && sha256(readFileSync(join(root, expected))) !== sha256(readFileSync(source))) problems.push(`resources/sqlite/${expected} : contenu différent du module du paquet npm installé.`);
  return problems;
}

/**
 * Fusibles Electron attendus dans l'exécutable du paquet (décision 3B du 2026-10-15, audit SEC-02 du 2026-12-11,
 * `electron-builder.yml`) : [nom, position dans le fil V1, état]. « 1 » : actif, « 0 » : coupé. Les autres fusibles ne
 * sont pas contrôlés. Paquet de recette (`POS_DIST_RECETTE=1`, jamais diffusé) : seul EnableNodeCliInspectArguments y
 * reste actif, pour que Playwright puisse lancer l'application installée.
 */
export const EXPECTED_FUSES = Object.freeze([
  ['RunAsNode', 0, '0'],
  // SAP-11 (audit du 21/12/2026) : contrôlé à son état par défaut, pour qu'un changement ne passe pas inaperçu.
  // Chiffrement des témoins : sans objet (aucun témoin de valeur), coupé.
  ['EnableCookieEncryption', 1, '0'],
  ['EnableNodeOptionsEnvironmentVariable', 2, '0'],
  ['EnableNodeCliInspectArguments', 3, '0'],
  ['EnableEmbeddedAsarIntegrityValidation', 4, '1'],
  ['OnlyLoadAppFromAsar', 5, '1'],
  // Droits étendus des pages `file:` coupés (SAP-11) : l'interface est servie par `app://project-os/`, aucune page par `file:`.
  ['GrantFileProtocolExtraPrivileges', 7, '0'],
]);
/** Fusibles attendus d'un paquet de recette : ceux du paquet diffusé, débogueur de Node actif en plus. */
export const RECETTE_FUSES = Object.freeze(EXPECTED_FUSES.map(([name, index, state]) => [name, index, name === 'EnableNodeCliInspectArguments' ? '1' : state]));
/** Vrai si la construction en cours est un paquet de recette (variable `POS_DIST_RECETTE=1`). */
export const isRecetteBuild = (env = process.env) => env.POS_DIST_RECETTE === '1';
/** Installateur complet, modèle de transcription inclus (`POS_DIST_COMPLET=1`, posé par `scripts/dist-win-complet.mjs`, D-334). */
export const isCompleteBuild = (env = process.env) => env.POS_DIST_COMPLET === '1';
const FUSE_SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'latin1');

/**
 * Lit le fil de fusibles de l'exécutable (`Project OS.exe` sous Windows ; nom de l'exécutable Linux sinon) et le
 * compare à `EXPECTED_FUSES`. `required` (dossier `*-unpacked` réel) : exécutable ou fil absents refusent le paquet ;
 * sinon (dossier d'essai) un exécutable sans fil n'est pas contrôlé.
 */
export function inspectFuses(dir, required = false, expected = isRecetteBuild() ? RECETTE_FUSES : EXPECTED_FUSES) {
  const win = readdirSync(dir).some((n) => n.toLowerCase().endsWith('.exe'));
  const exe = (win ? ['Project OS.exe'] : ['project-os-desktop', 'project-os', 'Project OS']).map((n) => join(dir, n)).find((p) => existsSync(p));
  if (!exe) return required ? ['Fusibles : exécutable de l’application introuvable dans le paquet.'] : [];
  const bytes = readFileSync(exe);
  const at = bytes.indexOf(FUSE_SENTINEL);
  if (at < 0) return required ? ['Fusibles : fil de fusibles introuvable dans l’exécutable (Electron 12 ou plus attendu).'] : [];
  const wire = at + FUSE_SENTINEL.length;
  if (bytes[wire] !== 1) return [`Fusibles : version de fil ${bytes[wire]} inconnue (1 attendue).`];
  const length = bytes[wire + 1];
  const problems = [];
  for (const [name, index, state] of expected) {
    const actual = index < length ? String.fromCharCode(bytes[wire + 2 + index]) : 'absent';
    if (actual !== state) problems.push(`Fusibles : ${name} vaut « ${actual} », « ${state} » attendu (electron-builder.yml, electronFuses).`);
  }
  return problems;
}

const resolvePackageDir = (dir) => realpathSync(dir);
/** Validate optional formats before allowing only their pinned sources, notices and synthetic self-probe. */
export async function inspectFormatResources(dir) {
  // The existing archive inspection supplies the actionable incomplete-package error.
  if (!existsSync(join(dir, 'resources', 'app.asar'))) return [];
  const key = resolvePackageDir(dir), approved = new Map(), problems = [];
  verifiedFormatFiles.delete(key);
  const win = readdirSync(dir).some((name) => name.toLowerCase().endsWith('.exe'));
  const target = win ? 'win32-x64' : 'linux-x64';
  const oneRoot = join(dir, 'resources', 'one');
  const one = join(oneRoot, target);
  try {
    const pins = await oneManifestPins();
    if (existsSync(oneRoot)) {
      const st = lstatSync(oneRoot);
      const entries = readdirSync(oneRoot);
      if (!st.isDirectory() || st.isSymbolicLink() || entries.length !== 1 || entries[0] !== target) throw new Error('ONE : ressources hors de la cible empaquetée.');
    }
    if (existsSync(one)) {
      if (!pins[target]) throw new Error('ONE : aucun manifeste préparé pour la cible du paquet.');
      const { manifest } = await inspectOneComponent(one, pins[target]);
      if (`${manifest.target.platform}-${manifest.target.arch}` !== target) throw new Error('ONE : cible empaquetée incompatible.');
      for (const file of manifest.files) {
        if (['license', 'source', 'patch', 'probe', 'probe-expected'].includes(file.role)) approved.set(join(one, file.path), file.sha256);
      }
    } else if (pins[target]) throw new Error('ONE : composant préparé absent du paquet.');
    // D-341 : le lecteur OneNote WebAssembly est livré dans tout installateur Windows (sections .one sans rien installer).
    else if (win) throw new Error('ONE : lecteur OneNote absent du paquet Windows (node scripts/one/build.mjs --target wasm, D-341).');
  } catch (error) { problems.push(error instanceof Error ? error.message : 'ONE : inspection impossible.'); }
  const sheetjs = join(dir, 'resources', 'sheetjs');
  const sheetjsProblems = inspectSheetjsComponent(sheetjs, true);
  problems.push(...sheetjsProblems);
  if (!sheetjsProblems.length && existsSync(sheetjs)) {
    for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.txt', 'provenance.json']) approved.set(join(sheetjs, name), sha256(readOdbResource(join(sheetjs, name), 64 * 1024, `SheetJS/${name}`)));
  }
  // Lecteur .mpp (D-341) : ses textes de licence et avis (identiques à ceux des fichiers d'essai tiers de POI) sont
  // admis une fois le composant entier vérifié.
  problems.push(...inspectMppComponent(join(dir, 'resources', 'mpp'), win));
  for (const [f, h] of approvedMppTexts(dir)) approved.set(f, h);
  if (!problems.length) verifiedFormatFiles.set(key, approved);
  return problems;
}

export function inspectSheetjsComponent(dir, required = false) {
  if (!existsSync(dir)) return required ? ['SheetJS : composant préparé absent du paquet.'] : [];
  const files = ['xlsx.mjs', 'worker.mjs', 'component.json', 'LICENSE', 'THIRD_PARTY_NOTICES.txt', 'provenance.json'];
  try {
    const st = lstatSync(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('SheetJS : dossier ordinaire attendu.');
    if (readdirSync(dir).some((name) => !files.includes(name))) throw new Error('SheetJS : ressource inattendue.');
    const component = JSON.parse(readOdbResource(join(dir, 'component.json'), 4096, 'SheetJS/component.json').toString('utf8'));
    const engine = '1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db';
    const worker = '1768265a8306969f4b570205ebf353686be7c2395cc91e6d8379caaa08593839';
    if (component.protocol !== 1 || component.version !== '0.20.3' || component.license !== 'Apache-2.0' ||
      component.engineSha256 !== engine || component.workerSha256 !== worker ||
      Object.keys(component).some((key) => !['protocol', 'version', 'license', 'engineSha256', 'workerSha256'].includes(key))) throw new Error('SheetJS : identité de composant invalide.');
    for (const [name, expected, limit] of [['xlsx.mjs', engine, 2 * 1024 * 1024], ['worker.mjs', worker, 64 * 1024],
      ['LICENSE', '4d2a38ac35cda06a555c84074a819d413339cd3691b822cae50f8f322fe01f64', 64 * 1024]]) {
      if (sha256(readOdbResource(join(dir, name), limit, `SheetJS/${name}`)) !== expected) throw new Error(`SheetJS/${name} : empreinte incorrecte.`);
    }
    const notices = readOdbResource(join(dir, 'THIRD_PARTY_NOTICES.txt'), 64 * 1024, 'SheetJS/notices').toString('utf8');
    if (!notices.includes('SheetJS Community Edition 0.20.3') || !notices.includes('SheetJS LLC') || !notices.includes('Apache License, Version 2.0')) throw new Error('SheetJS : notices incomplètes.');
    const provenance = JSON.parse(readOdbResource(join(dir, 'provenance.json'), 64 * 1024, 'SheetJS/provenance').toString('utf8'));
    if (provenance.repository !== 'https://git.sheetjs.com/sheetjs/sheetjs.git' || provenance.tag !== 'v0.20.3' ||
      provenance.tagObject !== 'f30a4dfd4c994f2c1ce57f6cb0281917bca76e7f' ||
      provenance.commit !== '8a7cfd47bde8258c0d91df6a737bf0136699cdf8' || provenance.tagSigned !== false ||
      provenance.files?.['xlsx.mjs'] !== engine || Object.keys(provenance.runtimeDependencies ?? { missing: true }).length !== 0) throw new Error('SheetJS : provenance invalide.');
    return [];
  } catch (error) { return [error instanceof Error ? error.message : 'SheetJS : inspection impossible.']; }
}

const ODB_SOURCE = fileURLToPath(new URL('../resources/odb/', import.meta.url));
const ODB_BRIDGE = fileURLToPath(new URL('../scripts/odb/project_os_odb.py', import.meta.url));
const ODB_MIME = Buffer.from('application/vnd.oasis.opendocument.base');
const ODB_HASH = /^[a-f0-9]{64}$/;

/** Small resources only. Reject links/special files before opening; the descriptor owns the size bound. */
function readOdbResource(path, max, label) {
  let fd;
  try {
    // Le nom se contrôle après l'ouverture : il doit encore désigner ce fichier, et pas un lien.
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0), 0o600);
    const info = fstatSync(fd);
    const entry = lstatSync(path);
    if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('not regular');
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

/**
 * Runtime Java livré (D-341, `scripts/prepare-java.mjs`) pour les lecteurs Access et `.mpp` : Temurin 21.0.13+9 réduit
 * par jlink. `required` (paquet Windows réel) : absent = refus, car Access et `.mpp` y deviendraient indisponibles sans
 * Java installé. Présent : exécutable de la plateforme du paquet, textes de licence (`legal/java.base`), manifeste à la
 * version et aux modules attendus, aucun outil de développement (`jdk.compiler`, `jmods`, `include`), taille bornée.
 */
export const JAVA_RUNTIME_MAX_BYTES = 90 * 1024 * 1024;
/**
 * Modules exacts du runtime (ceux de `JAVA_MODULES` dans `scripts/prepare-java.mjs` et leurs dépendances, résolues par
 * jlink), triés : tout autre ensemble (outil de développement, débogueur, module manquant) est refusé.
 */
export const JAVA_RUNTIME_MODULES = 'java.base java.datatransfer java.desktop java.logging java.prefs java.scripting java.sql java.transaction.xa java.xml jdk.charsets jdk.unsupported';
export function inspectJavaComponent(dir, { win, required = false }) {
  if (!existsSync(dir)) return required ? ['resources/java : runtime Java absent (lecteur Access indisponible sans Java installé sur le poste).'] : [];
  if (!lstatSync(dir).isDirectory() || lstatSync(dir).isSymbolicLink()) return ['resources/java : dossier ordinaire attendu.'];
  const problems = [];
  const exe = join(dir, 'bin', win ? 'java.exe' : 'java');
  if (!existsSync(exe) || !lstatSync(exe).isFile()) problems.push(`resources/java/bin/${win ? 'java.exe' : 'java'} : exécutable absent.`);
  // Sans la machine virtuelle ni l'image des modules, `java` ne démarre pas : un dossier réduit à son exécutable ne suffit pas.
  for (const part of [['lib', 'modules'], win ? ['bin', 'server', 'jvm.dll'] : ['lib', 'server', 'libjvm.so']]) {
    const f = join(dir, ...part);
    if (!existsSync(f) || !lstatSync(f).isFile()) problems.push(`resources/java/${part.join('/')} : absent (runtime incomplet).`);
  }
  if (!existsSync(join(dir, 'legal', 'java.base', 'LICENSE'))) problems.push('resources/java/legal/java.base/LICENSE : texte de licence absent.');
  for (const forbidden of ['jmods', 'include', 'demo']) if (existsSync(join(dir, forbidden))) problems.push(`resources/java/${forbidden} : entrée de développement inattendue.`);
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(dir, 'component.json'), 'utf8')); }
  catch { return [...problems, 'resources/java/component.json : manifeste illisible.']; }
  if (manifest?.protocol !== 1 || manifest.version !== '21.0.13+9' || manifest.target !== (win ? 'win32-x64' : 'linux-x64') || !String(manifest.license ?? '').includes('Classpath-exception')) problems.push('resources/java/component.json : identité du runtime invalide.');
  let release = '';
  try { release = readFileSync(join(dir, 'release'), 'utf8'); } catch { problems.push('resources/java/release : absent.'); }
  const modules = (/^MODULES="([^"]*)"/m.exec(release)?.[1] ?? '').split(' ').filter(Boolean).sort().join(' ');
  if (release && (!release.includes('JAVA_VERSION="21.0.13"') || modules !== JAVA_RUNTIME_MODULES)) problems.push('resources/java/release : version ou modules inattendus.');
  let total = 0;
  for (const { path: f, link } of walk(dir)) {
    if (link) { problems.push(`resources/java : lien symbolique ${basename(f)}.`); continue; }
    total += statSync(f).size;
  }
  if (total > JAVA_RUNTIME_MAX_BYTES) problems.push(`resources/java : ${Math.round(total / 1048576)} Mio, au-delà de ${JAVA_RUNTIME_MAX_BYTES / 1048576} Mio.`);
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
 * Empreintes des bibliothèques du lecteur `.mpp` (mêmes valeurs que `MPP_LIBRARY_HASHES` de
 * `src/backend/modules/imports/mpp.ts` et de `scripts/prepare-mpp.mjs`, comparées par un essai).
 */
export const MPP_LIBRARY_HASHES = Object.freeze({
  'mpxj-16.11.0.jar': '9939a6c4b8f4fd5e7c47e59ab474e86c71b9e559de42bbb41f805ad5da4a765f',
  'poi-5.5.1.jar': '6c52e876ca75775a11b56e4b36a7541f682827f56406725fcd87560b792ee3d8',
  'commons-io-2.21.0.jar': '7d643a2afea8b058b762aa6fb90e5b256f6c729739f8b3784c3370ddc609e88d',
  'commons-collections4-4.5.0.jar': '00f93263c267be201b8ae521b44a7137271b16688435340bf629db1bac0a5845',
  'commons-math3-3.6.1.jar': '1e56d7b058d28b65abd256b8458e3885b674c1d588fa43cd7d1cbb9c7ef2b308',
  'SparseBitSet-1.3.jar': 'f76b85adb0c00721ae267b7cfde4da7f71d3121cc2160c9fc00c0c89f8c53c8a',
  'log4j-api-2.24.3.jar': '5b4a0a0cd0e751ded431c162442bdbdd53328d1f8bb2bae5fc1bbeee0f66d80f',
  'commons-codec-1.20.0.jar': '6af66595f9f6a7bb58ce66518d6888d40b547c366d2262f06676eee19528ff66',
  'rtfparserkit-1.16.0.jar': 'aa13625c4a9fc0234caf5e13a6cc3f44ce0d34c5541bb4b1d8ecaf52cb031237',
});
/**
 * Textes figés du lecteur .mpp : licence LGPL (dépôt MPXJ, révision épinglée), licence et avis de POI (tirés du JAR épinglé),
 * source correspondante de MPXJ (Maven Central, épinglée par scripts/prepare-mpp.mjs).
 */
export const MPP_PINNED_FILES = Object.freeze({
  'LICENSE-LGPL-2.1.txt': '20c17d8b8c48a600800dfd14f95d5cb9ff47066a9641ddeab48dc54aec96e331',
  'LICENSE-APACHE-2.0-POI.txt': '6e7c918e5a49f677c1b85a9eb2d035cd85c217fc42af6b4a336964a434001a9c',
  'NOTICE-POI.txt': '8e41ec916a59981a28397e2b46d7fb851eea02f7d179d75f030eb248916a4a09',
  'sources/mpxj-16.11.0-sources.jar': '08a5378dffd6b4df44bc890acfd3042cdb8f836b90b6438ad55861a4deb113e7',
});
/** Textes de licence du lecteur .mpp admis malgré leur double dans les fichiers d'essai : seulement à leur empreinte figée. */
function approvedMppTexts(dir) {
  const mpp = join(dir, 'resources', 'mpp');
  const approved = new Map();
  if (!existsSync(mpp) || inspectMppComponent(mpp).length) return approved;
  for (const name of ['LICENSE-LGPL-2.1.txt', 'LICENSE-APACHE-2.0-POI.txt', 'NOTICE-POI.txt']) approved.set(join(mpp, name), MPP_PINNED_FILES[name]);
  return approved;
}
const MPP_FILES = ['project-os-mpp.jar', 'component.json', 'sources/mpxj-16.11.0-sources.jar', 'src/ProjectOsMpp.java', 'LICENSE-LGPL-2.1.txt', 'LICENSE-APACHE-2.0-POI.txt', 'NOTICE-POI.txt', 'THIRD_PARTY_NOTICES.txt', 'REMPLACER-MPXJ.txt', ...Object.keys(MPP_LIBRARY_HASHES).map((f) => `lib/${f}`)];

/**
 * Lecteur `.mpp` livré (D-341, réponse du propriétaire à IMP-MPP-Q1) : exactement les fichiers attendus, empreintes des
 * bibliothèques et de la passerelle, source de MPXJ, texte LGPL et notice de remplacement (LGPL-2.1 § 6).
 * `required` (paquet Windows réel) : absent = refus.
 */
export function inspectMppComponent(dir, required = false) {
  if (!existsSync(dir)) return required ? ['mpp : lecteur .mpp absent du paquet Windows (npm run prepare:mpp, D-341).'] : [];
  if (!lstatSync(dir).isDirectory() || lstatSync(dir).isSymbolicLink()) return ['mpp : dossier ordinaire attendu.'];
  const problems = [];
  for (const { path: f, link } of walk(dir)) {
    const rel = relative(dir, f).split(sep).join('/');
    if (link) problems.push(`mpp/${rel} : lien symbolique.`);
    else if (!MPP_FILES.includes(rel)) problems.push(`mpp/${rel} : entrée inattendue.`);
  }
  for (const rel of MPP_FILES) {
    const path = join(dir, ...rel.split('/'));
    if (!existsSync(path) || !lstatSync(path).isFile() || statSync(path).size === 0) problems.push(`mpp/${rel} : fichier ordinaire absent.`);
  }
  if (problems.length) return problems;
  for (const [file, hash] of Object.entries(MPP_LIBRARY_HASHES)) if (sha256(readFileSync(join(dir, 'lib', file))) !== hash) problems.push(`mpp/lib/${file} : empreinte incorrecte.`);
  for (const [rel, hash] of Object.entries(MPP_PINNED_FILES)) if (sha256(readFileSync(join(dir, ...rel.split('/')))) !== hash) problems.push(`mpp/${rel} : empreinte incorrecte.`);
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(dir, 'component.json'), 'utf8')); }
  catch { return [...problems, 'mpp/component.json : manifeste illisible.']; }
  if (manifest?.protocol !== 1 || manifest.engineVersion !== '16.11.0' || manifest.javaMin !== 21 || !/^[a-f0-9]{64}$/.test(manifest.bridgeSha256 ?? '')) problems.push('mpp/component.json : identité de composant invalide.');
  else if (sha256(readFileSync(join(dir, 'project-os-mpp.jar'))) !== manifest.bridgeSha256) problems.push('mpp : empreinte de passerelle incorrecte.');
  if (!readFileSync(join(dir, 'REMPLACER-MPXJ.txt'), 'utf8').includes('composants\\mpp')) problems.push('mpp : notice de remplacement de MPXJ incomplète.');
  const notices = readFileSync(join(dir, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  if (!notices.includes('MPXJ 16.11.0') || !notices.includes('REMPLACER-MPXJ.txt') || notices.includes('empreintes sont figées')) problems.push('mpp : avis de tiers incomplets ou périmés (npm run prepare:mpp).');
  return problems;
}

/** Avis des logiciels libres (D-361) : à la racine de `resources`, au contenu exact de `resources/LOGICIELS-LIBRES.txt` du dépôt. */
export const FREE_SOFTWARE_NOTICE = 'LOGICIELS-LIBRES.txt';
export function inspectFreeSoftwareNotice(resourcesDir, required = false) {
  const f = join(resourcesDir, FREE_SOFTWARE_NOTICE);
  const delivered = readRegularFile(f);
  if (!delivered) {
    if (lstatSync(f, { throwIfNoEntry: false })) return [`${FREE_SOFTWARE_NOTICE} : fichier ordinaire attendu.`];
    return required ? [`${FREE_SOFTWARE_NOTICE} : avis des logiciels libres absent du paquet Windows (sources et droits LGPL, D-361).`] : [];
  }
  const expected = readFileSync(fileURLToPath(new URL(`../resources/${FREE_SOFTWARE_NOTICE}`, import.meta.url)));
  return delivered.equals(expected) ? [] : [`${FREE_SOFTWARE_NOTICE} : contenu différent de resources/${FREE_SOFTWARE_NOTICE} du dépôt.`];
}

/** Licence de Project OS (D-1252) : à la racine de `resources`, au contenu exact de `LICENSE` du dépôt, dans tout paquet réel. */
export const PRODUCT_LICENCE = 'LICENCE-PROJECT-OS.txt';
export function inspectProductLicence(resourcesDir, required = false) {
  const delivered = readRegularFile(join(resourcesDir, PRODUCT_LICENCE));
  if (!delivered) return required ? [`${PRODUCT_LICENCE} : licence de Project OS absente du paquet (écrite par scripts/build.mjs, D-1252).`] : [];
  return delivered.equals(readFileSync(fileURLToPath(new URL('../LICENSE', import.meta.url)))) ? [] : [`${PRODUCT_LICENCE} : contenu différent de LICENSE du dépôt.`];
}

/** Fichiers propres à Project OS dans `resources` : ils n'ont pas de composant dans la liste. Avis et manifestes admis. */
const OWN_RESOURCES = new Set(['app.asar', 'odb', 'engine/stt-worker.js', 'sheetjs/worker.mjs', 'access/project-os-access.jar', 'mpp/project-os-mpp.jar', 'mpp/src/ProjectOsMpp.java']);
const NOTICE_OR_MANIFEST = /\.(txt|json)$|(^|\/)LICENSE$/i;

/** Contenu d'un fichier ordinaire, ou `null` (absent, dossier, lien) : contrôlé et lu par le même descripteur. */
function readRegularFile(path) {
  let fd;
  try { fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); } catch { return null; }
  try { return fstatSync(fd).isFile() && !lstatSync(path).isSymbolicLink() ? readFileSync(fd) : null; } finally { closeSync(fd); }
}

/**
 * Avis de licence et liste des composants livrés (EFC-13, EFC-06, audit du 21/12/2026), écrits par `scripts/build.mjs`.
 * Les deux sont en clair dans `resources` (electron-builder les retire de app.asar), au contenu de la construction (`built`,
 * dossier `dist/`, quand il est là). Dans un paquet Windows, la liste dit vrai dans les deux sens : chaque emplacement déclaré
 * existe, et chaque fichier de `resources` appartient à un composant déclaré ou à Project OS. La liste ne décrit que l'installateur Windows : elle n'est pas demandée ailleurs.
 */
export function inspectComponentsList(dir, built = fileURLToPath(new URL('../dist/', import.meta.url))) {
  const resources = join(dir, 'resources');
  const win = readdirSync(dir).some((n) => n.toLowerCase().endsWith('.exe'));
  const problems = [];
  const contents = new Map();
  for (const name of win ? [NOTICES_FILE, COMPONENTS_FILE] : [NOTICES_FILE]) {
    const delivered = readRegularFile(join(resources, name));
    const expected = readRegularFile(join(built, name));
    contents.set(name, delivered);
    if (!delivered) problems.push(`resources/${name} : absent du paquet (écrit par scripts/build.mjs).`);
    else if (expected && !expected.equals(delivered)) problems.push(`resources/${name} : contenu différent de dist/${name} (paquet d'une autre construction).`);
  }
  if (problems.length || !win) return problems;
  let list;
  try { list = JSON.parse(contents.get(COMPONENTS_FILE).toString('utf8')); }
  catch { return [`resources/${COMPONENTS_FILE} : fichier illisible.`]; }
  problems.push(...componentsListProblems(list));
  if (problems.length) return problems;
  const declared = declaredPaths(list);
  for (const p of declared) if (!existsSync(join(dir, p))) problems.push(`${COMPONENTS_FILE} : ${p} déclaré mais absent du paquet.`);
  const covered = (path) => declared.some((p) => `resources/${path}` === p || `resources/${path}`.startsWith(`${p}/`)) || [...OWN_RESOURCES].some((p) => path === p || path.startsWith(`${p}/`));
  for (const { path } of walk(resources)) {
    const rel = posix(relative(resources, path));
    if (!NOTICE_OR_MANIFEST.test(rel) && !covered(rel)) problems.push(`resources/${rel} : fichier livré sans composant dans ${COMPONENTS_FILE} (scripts/composants-livres.mjs).`);
  }
  return problems;
}

/** Contenu d'un fichier de app.asar, ou `null`. */
function readAsarFile(asarPath, path) {
  const file = listAsar(asarPath).files.find((f) => f.path === path);
  if (!file || file.offset === null) return null;
  const buf = Buffer.alloc(file.size);
  const fd = openSync(asarPath, 'r');
  try { return readSync(fd, buf, 0, file.size, file.offset) === file.size ? buf : null; } finally { closeSync(fd); }
}

/**
 * Java et moteur de transcription livrés (V-21 de l'audit du 21/12/2026) : le relevé d'empreintes de app.asar, que l'application
 * installée relit avant de les lancer, doit être exactement celui des fichiers du paquet. Un écart rendrait ces fonctions
 * indisponibles chez la personne : composant préparé après la construction, fichier signé ou filtré par l'empaquetage.
 */
export function inspectShippedPins(dir) {
  const resources = join(dir, 'resources');
  if (!['java', 'engine'].some((n) => existsSync(join(resources, n)))) return [];
  const bytes = readAsarFile(join(resources, 'app.asar'), `dist/main/${PINS_FILE}`);
  if (!bytes) return [`app.asar : dist/main/${PINS_FILE} absent (écrit par scripts/build.mjs).`];
  let pins;
  try { pins = JSON.parse(bytes.toString('utf8')); } catch { return [`app.asar : dist/main/${PINS_FILE} illisible.`]; }
  const win = readdirSync(dir).some((n) => n.toLowerCase().endsWith('.exe'));
  return pinsProblems(resources, pins, win ? 'win32-x64' : 'linux-x64');
}

/**
 * `resources/engine` du paquet (extraResources du moteur de transcription local, SEC-H-3) :
 *   - aucun modèle livré (`models/`, D-334) ;
 *   - fichiers attendus présents et non vides (ENGINE_FILES ; sur Windows aussi l'addon sherpa-onnx et le module
 *     JavaScript de liaison, embarqués par les extraResources `win:`) ;
 *   - `engine/node_modules` ne contient que les paquets sherpa-onnx attendus ;
 *   - aucun reliquat de téléchargement ou d'essai : dossier `dl/`, archive brute (`*.tar.bz2`, `*.zip`, `*.part`…),
 *     échantillon média (`*.wav`…) ;
 *   - taille totale bornée par `max` (ENGINE_MAX_BYTES par défaut).
 * `required` : le moteur est obligatoire (paquet réel) ; sinon un `resources/engine` absent n'est pas un constat,
 * mais un moteur présent est toujours contrôlé. Liste vide : conforme.
 */
export function inspectExtraResources(dir, { win = false, required = false, model = 'absent', max = model === 'required' ? ENGINE_COMPLETE_MAX_BYTES : ENGINE_MAX_BYTES } = {}) {
  const problems = [];
  const engine = join(dir, 'resources', 'engine');
  if (!existsSync(engine)) {
    if (required) problems.push(`resources/engine : dossier absent — moteur de transcription local non embarqué (VAD, worker${win ? ', runtime sherpa-onnx' : ''} attendus des extraResources).`);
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
  // Modèle livré dans l'installateur allégé (D-334) : refusé, même vide (il se télécharge au premier usage).
  if (model === 'required') {
    // Installateur complet : les trois fichiers du modèle, tailles et empreintes exactes, et rien d'autre sous models/.
    const dirModel = join(engine, 'models', 'whisper-small');
    for (const f of MODEL_FILES) {
      const p = join(dirModel, f.name);
      const bytes = readRegularFile(p);
      if (!bytes) problems.push(`resources/engine/models/whisper-small/${f.name} : fichier du modèle absent (installateur complet).`);
      else if (bytes.length !== f.bytes || sha256(bytes) !== f.sha256) problems.push(`resources/engine/models/whisper-small/${f.name} : taille ou empreinte différente du modèle attendu.`);
    }
    if (existsSync(join(engine, 'models'))) {
      const expected = new Set(MODEL_FILES.map((f) => `models/whisper-small/${f.name}`));
      for (const { path: f } of walk(join(engine, 'models'))) {
        const rel = posix(relative(engine, f));
        if (!expected.has(rel)) problems.push(`resources/engine/${rel} : fichier inattendu sous models/ (installateur complet).`);
      }
    }
  } else if (existsSync(join(engine, 'models'))) problems.push('resources/engine/models/ : modèle de transcription livré dans l’installateur (D-334 : il est téléchargé au premier usage ou copié depuis un dossier ; filtre « !models/** » d’electron-builder.yml).');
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
  if (total > max) problems.push(`resources/engine : ${total} octets au-delà de la borne de ${max} (contenu attendu ≈ 52 Mio, sans modèle) — reliquats ou contenu superflu.`);
  return problems;
}

/**
 * Bibliothèque sherpa-onnx d'un paquet Windows : construction officielle sans synthèse de la parole, exigée à l'octet. Celle du
 * paquet npm contient eSpeak NG (GPL-3.0 ou ultérieure), que le propriétaire a choisi de retirer (2026-12-22) : refusée.
 */
export function inspectSherpaLibrary(engine, library = SHERPA_WINDOWS.library) {
  const rel = `node_modules/sherpa-onnx-win-x64/${library.name}`;
  const delivered = readRegularFile(join(engine, rel));
  if (!delivered) return [`resources/engine/${rel} : bibliothèque absente (node scripts/fetch-local-stt.mjs).`];
  if (sha256(delivered) !== library.sha256) return [`resources/engine/${rel} : la construction officielle sans synthèse de la parole est attendue (SHERPA_WINDOWS de scripts/fetch-local-stt.mjs).`];
  return [];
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
    const formatProblems = await inspectFormatResources(dir);
    // Do not let the general fingerprint pass open resources from an invalid format inventory.
    const unpackedProblems = formatProblems.length ? formatProblems : inspectUnpacked(dir, prints);
    const problems = unpackedProblems.length ? unpackedProblems : [...inspectComponentsList(dir), ...inspectShippedPins(dir)];
    if (problems.length) {
      failed = true;
      console.error(`Paquet ${dir} refusé :\n- ${problems.join('\n- ')}`);
    } else console.log(`Paquet ${dir} : aucun fichier d’essai, racine de app.asar conforme (${prints.size} empreintes de tests/ comparées).`);
  }
  process.exit(failed ? 1 : 0);
}
