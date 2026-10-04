// Inspection du paquet construit (MC25-L-1, recette de l'installateur de la coordination) : le test de configuration
// de L lit `electron-builder.yml`, pas les options de la commande ni les crochets (`afterPack`…). Ce contrôle lit ce qui
// a réellement été empaqueté, après `electron-builder` :
//   1. `resources/app.asar` ne contient à sa racine que `dist/` et `package.json` (motifs `files` ; aucune dépendance
//      d'exécution) et aucune carte de source `.map` ;
//   2. aucun fichier du paquet (dans `app.asar` ou hors de lui) n'a le contenu d'un fichier de `tests/` (fichiers tiers
//      d'essai de R-44 compris) ; les fichiers de moins de 64 octets ne sont pas comparés (contenus trop communs) ;
//   3. archive complète et lisible (`dist/` et `package.json` présents, données entières), aucun lien symbolique dans le
//      dossier dépaqueté (MC26-COORD-P-4, P-8).
// Les commandes de construction suppriment le dossier dépaqueté avant electron-builder : un dossier périmé d'une
// construction précédente n'est jamais inspecté à la place du nouveau (MC26-COORD-P-3) ; cet ordre est tenu par
// `tests/unit/dist-dossier-perime.test.ts` (MC26-COORD-P-13).
// Usage : node scripts/check-package.mjs [dossier-dépaqueté…] (par défaut : `release/*-unpacked`). Sortie 1 si refus.
import { createHash } from 'node:crypto';
import { existsSync, openSync, readFileSync, readSync, closeSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIN_COMPARED = 64;
const ASAR_ROOT = new Set(['dist', 'package.json']);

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
  for (const { path: f, link } of walk(dir)) {
    if (link) {
      problems.push(`${posix(relative(dir, f))} : lien symbolique (non suivi ; un paquet n'en contient pas).`);
      continue;
    }
    if (f === asarPath || statSync(f).size < MIN_COMPARED) continue;
    const hit = prints.get(sha256(readFileSync(f)));
    if (hit) problems.push(`${posix(relative(dir, f))} a le contenu de ${hit}.`);
  }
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
