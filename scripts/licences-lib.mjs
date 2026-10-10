// Licences des composants distribués (docs/DEPENDENCIES.md), partagé par `check-licenses.mjs` (inventaire) et
// `build.mjs` (contrôle après regroupement et fichier d'avis tiers). Revue Q23-1, Q23-2, Q23-4 du pré-câblage Q-23.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';

export const PERMISSIVE = new Set(['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'CC-BY-4.0']);
// Code réellement embarqué dans l'application construite (bundles main/preload/renderer + runtime). Les dépendances
// de ces paquets (ordinaires, facultatives installées, pairs installées) sont embarquées avec eux et contrôlées de même,
// sauf celles d'`electron` (téléchargement du binaire, non distribuées). Bibliothèques reprises sur décision Q-23 du
// propriétaire (2026-10-06, revue dans docs/DEPENDENCIES.md) : lucide-react, node-diff3, imapflow, nodemailer.
// `sherpa-onnx-node` (R-34) n'est pas regroupé : chargé à l'exécution par le processus de travail de la transcription
// locale (`createRequire` depuis resources/engine/node_modules) — listé ici car distribué et à inventaire de licences.
export const SHIPPED = ['electron', 'react', 'react-dom', 'scheduler', 'zod', 'lucide-react', 'node-diff3', 'imapflow', 'nodemailer', 'sherpa-onnx-node'];
export const RUNTIME_ONLY = new Set(['electron']);

/**
 * Expression SPDX : vraie si on a le droit de distribuer sous une licence permissive. `AND` lie plus fort que `OR`,
 * parenthèses respectées ; `WITH` (exception) et toute forme inconnue rendent la branche non permissive (examen à la
 * main). Un identifiant suivi de `+` n'est permissif que s'il l'est sans le `+`.
 */
export function isPermissive(expression, permissive = PERMISSIVE) {
  const tokens = String(expression).match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  function primary() {
    const t = tokens[i++];
    if (t === '(') {
      const v = orExpr();
      if (tokens[i++] !== ')') throw new Error('parenthèse');
      return v;
    }
    if (t === undefined || t === ')' || /^(AND|OR|WITH)$/i.test(t)) throw new Error('forme');
    if (/^WITH$/i.test(peek() ?? '')) {
      i += 2;
      return false;
    }
    return permissive.has(t.replace(/\+$/, ''));
  }
  function andExpr() {
    let v = primary();
    while (/^AND$/i.test(peek() ?? '')) {
      i++;
      v = primary() && v;
    }
    return v;
  }
  function orExpr() {
    let v = andExpr();
    while (/^OR$/i.test(peek() ?? '')) {
      i++;
      v = andExpr() || v;
    }
    return v;
  }
  try {
    const v = orExpr();
    return i === tokens.length && v;
  } catch {
    return false;
  }
}

const licenseOf = (p) => (typeof p.license === 'string' ? p.license : Array.isArray(p.licenses) ? p.licenses.map((l) => l.type).join(' OR ') : 'INCONNUE');

/** Paquet trouvé comme Node le résout depuis `from` (dossier node_modules le plus proche, puis les parents). */
export function resolvePackage(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const pj = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(pj)) return { dir: realpathSync(dirname(pj)), p: JSON.parse(readFileSync(pj, 'utf8')) };
    if (dirname(dir) === dir) return null;
  }
}

/**
 * Fermeture des dépendances des composants distribués, une entrée par copie installée (chemin réel) : dépendances
 * ordinaires (absente = refus), facultatives et pairs seulement si elles sont installées.
 */
export function shippedClosure(root = process.cwd(), shipped = SHIPPED) {
  const out = new Map();
  function visit(name, from, via, required) {
    const r = resolvePackage(name, from);
    if (!r) {
      if (required) out.set(`absent:${name}`, { name, version: '?', license: 'absent', dir: null, via });
      return;
    }
    if (out.has(r.dir)) return;
    out.set(r.dir, { name: r.p.name, version: r.p.version, license: licenseOf(r.p), dir: r.dir, via });
    if (RUNTIME_ONLY.has(r.p.name)) return;
    for (const d of Object.keys(r.p.dependencies ?? {})) visit(d, r.dir, via, true);
    for (const d of Object.keys(r.p.optionalDependencies ?? {})) visit(d, r.dir, via, false);
    // Types seuls (`@types/…`) : jamais regroupés dans le code construit.
    for (const d of Object.keys(r.p.peerDependencies ?? {})) if (!d.startsWith('@types/')) visit(d, r.dir, via, false);
  }
  for (const name of shipped) visit(name, root, name, true);
  return out;
}

/** Nom du paquet qui contient un chemin de `node_modules` (le plus profond), sinon `null`. */
export function packageOfPath(path) {
  const parts = path.split(/[\\/]/);
  const k = parts.lastIndexOf('node_modules');
  if (k < 0 || k + 1 >= parts.length) return null;
  return parts[k + 1].startsWith('@') ? `${parts[k + 1]}/${parts[k + 2]}` : parts[k + 1];
}

/** Dossier du paquet (jusqu'au nom) qui contient un chemin de `node_modules`. */
export function packageDirOfPath(path) {
  const name = packageOfPath(path);
  if (!name) return null;
  const parts = path.split(/[\\/]/);
  const k = parts.lastIndexOf('node_modules');
  return parts.slice(0, k + 1 + name.split('/').length).join(sep);
}

/** Fichiers de licence d'un paquet ; pour une double licence, celui de la branche permissive retenue s'il existe. */
function licenseTexts(dir, license) {
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f)).sort();
  const permissiveFile = files.find((f) => /\.mit$/i.test(f));
  const chosen = / OR /i.test(license) && permissiveFile ? [permissiveFile] : files;
  return chosen.map((f) => readFileSync(join(dir, f), 'utf8').trim());
}

/** Texte du fichier d'avis tiers pour les paquets regroupés (une entrée par nom et version). */
export function noticesText(entries) {
  const seen = new Set();
  const blocks = [];
  for (const e of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const key = `${e.name}@${e.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const texts = licenseTexts(e.dir, e.license);
    blocks.push(`${key} — ${e.license}\n\n${texts.length ? texts.join('\n\n') : '(aucun fichier de licence dans le paquet)'}`);
  }
  return `Project OS — avis des composants tiers regroupés dans l'application\n\nElectron et Chromium : voir LICENSE.electron.txt et LICENSES.chromium.html à côté de l'exécutable.\n\n${blocks.join(`\n\n${'-'.repeat(78)}\n\n`)}\n`;
}
