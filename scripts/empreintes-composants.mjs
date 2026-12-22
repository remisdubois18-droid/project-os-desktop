// Empreintes des composants lancés depuis `resources/` (SAP-09, V-21 de l'audit du 21/12/2026) : moteur de transcription
// (bibliothèques sherpa-onnx, détection de la parole) et Java livré. Hors de l'archive de l'application, dans un dossier que la
// session peut modifier (installation par compte), ils sont relus avant usage par `src/backend/util/shipped-files.ts`.
//
// `scripts/build.mjs` écrit le relevé dans dist/main/empreintes-composants.json. Il est livré dans app.asar, dont l'empreinte est
// ancrée dans l'exécutable Windows : la liste est protégée comme le code. Les composants doivent donc être préparés AVANT la
// construction ; scripts/check-package.mjs relit le relevé dans l'archive et le compare aux fichiers du paquet, dans les deux sens.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';

/** Nom du relevé, à côté du code de la partie locale (dist/main/). */
export const PINS_FILE = 'empreintes-composants.json';

/**
 * Dossiers contrôlés en entier, relatifs au dossier du composant dans `resources/` : tout fichier en plus y est refusé (une
 * bibliothèque glissée à côté d'un programme serait chargée à la place de celle du système).
 */
export const PINNED_FOLDERS = Object.freeze({ java: ['.'], engine: ['node_modules', 'vad'] });

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/** Fichiers d'un dossier, chemins relatifs « / » ; un lien ou un fichier spécial lève. */
export function filesUnder(dir) {
  const out = [];
  const walk = (at, prefix) => {
    for (const e of readdirSync(at, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(at, e.name), rel);
      else if (e.isFile()) out.push(rel);
      else throw new Error(`${join(at, e.name)} : ni fichier ni dossier ordinaire.`);
    }
  };
  walk(dir, '');
  return out;
}

const sorted = (entries) => Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : 1)));

/** Relevé d'un dossier de composant tel que livré (`resources/java`, `resources/engine`) : chemin relatif → empreinte. */
export function deliveredPins(dir, folders) {
  const out = [];
  for (const folder of folders) {
    const at = folder === '.' ? dir : join(dir, folder);
    if (!existsSync(at)) continue;
    for (const rel of filesUnder(at)) out.push([folder === '.' ? rel : posix.join(folder, rel), sha256(join(at, ...rel.split('/')))]);
  }
  return sorted(out);
}

/** Copies d'electron-builder.yml, depuis les sources : [dossier source, dossier livré, fichiers retenus]. */
const ENGINE_SOURCES = {
  'win32-x64': [
    ['build/engine/vad', 'vad', () => true],
    ['node_modules/sherpa-onnx-node', 'node_modules/sherpa-onnx-node', () => true],
    ['node_modules/sherpa-onnx-win-x64', 'node_modules/sherpa-onnx-win-x64', (f) => !['sherpa-onnx-c-api.dll', 'sherpa-onnx-cxx-api.dll'].includes(f)],
    ['build/engine-windows', 'node_modules/sherpa-onnx-win-x64', (f) => f === 'sherpa-onnx-c-api.dll'],
  ],
  // Paquet Linux de recette : aucune bibliothèque de transcription livrée.
  'linux-x64': [['build/engine/vad', 'vad', () => true]],
};

function enginePins(root, target) {
  const out = [];
  for (const [from, to, keep] of ENGINE_SOURCES[target]) {
    const dir = join(root, ...from.split('/'));
    const files = existsSync(dir) ? filesUnder(dir).filter(keep) : [];
    if (files.length === 0) return null; // composant non préparé (construction de développement)
    for (const f of files) out.push([`${to}/${f}`, sha256(join(dir, ...f.split('/')))]);
  }
  return sorted(out);
}

/** Relevé complet, par cible ; `null` pour un composant non préparé : l'application installée refuse alors de le lancer. */
export function sourcePins(root) {
  const java = (target) => {
    const dir = join(root, 'build', 'java', target);
    return existsSync(join(dir, 'component.json')) ? deliveredPins(dir, PINNED_FOLDERS.java) : null;
  };
  const targets = Object.fromEntries(Object.keys(ENGINE_SOURCES).map((t) => [t, { java: java(t), engine: enginePins(root, t) }]));
  return { folders: PINNED_FOLDERS, targets };
}

/** Écarts entre le relevé d'une cible (lu dans app.asar) et les fichiers du paquet (`resources`). Vide : conforme. */
export function pinsProblems(resources, pins, target) {
  const problems = [];
  for (const [name, folders] of Object.entries(PINNED_FOLDERS)) {
    const dir = join(resources, name);
    const expected = pins?.targets?.[target]?.[name] ?? null;
    if (JSON.stringify(pins?.folders?.[name]) !== JSON.stringify(folders)) {
      problems.push(`${PINS_FILE} : dossiers contrôlés de resources/${name} absents ou différents.`);
      continue;
    }
    if (!existsSync(dir)) {
      if (expected) problems.push(`resources/${name} : absent du paquet, alors que ses empreintes sont dans ${PINS_FILE}.`);
      continue;
    }
    if (!expected) {
      problems.push(`resources/${name} : aucune empreinte dans ${PINS_FILE}, l'application installée refuserait de le lancer (préparer le composant avant scripts/build.mjs).`);
      continue;
    }
    let delivered;
    try { delivered = deliveredPins(dir, folders); } catch (e) { problems.push(e instanceof Error ? e.message.split(sep).join('/') : String(e)); continue; }
    for (const f of new Set([...Object.keys(expected), ...Object.keys(delivered)])) {
      if (!(f in delivered)) problems.push(`resources/${name}/${f} : absent du paquet (${PINS_FILE}).`);
      else if (!(f in expected)) problems.push(`resources/${name}/${f} : fichier sans empreinte dans ${PINS_FILE}.`);
      else if (delivered[f] !== expected[f]) problems.push(`resources/${name}/${f} : contenu différent de l'empreinte de ${PINS_FILE}.`);
    }
  }
  return problems;
}
