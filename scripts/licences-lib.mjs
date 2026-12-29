// Licences des composants distribués (docs/DEPENDENCIES.md), partagé par `check-licenses.mjs` (inventaire) et
// `build.mjs` (contrôle après regroupement et fichier d'avis tiers). Revue Q23-1, Q23-2, Q23-4 du pré-câblage Q-23.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';

export const PERMISSIVE = new Set(['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'CC-BY-4.0']);
// Code réellement embarqué dans l'application construite (bundles main/preload/renderer + runtime). Les dépendances
// de ces paquets (ordinaires, facultatives installées, pairs installées) sont embarquées avec eux et contrôlées de même,
// sauf celles d'`electron` (téléchargement du binaire, non distribuées). Bibliothèques reprises sur décision Q-23 du
// propriétaire (2026-10-06, revue dans docs/DEPENDENCIES.md) : lucide-react, node-diff3, imapflow
// (nodemailer, jamais employé, retiré : US-021, D-353).
// `sherpa-onnx-node` (R-34) n'est pas regroupé : chargé à l'exécution par le processus de travail de la transcription
// locale (`createRequire` depuis resources/engine/node_modules) — listé ici car distribué et à inventaire de licences.
// `better-sqlite3-multiple-ciphers` (D-315, MIT) : JavaScript regroupé, binaire N-API précompilé livré dans resources/sqlite/.
// `koffi` (D-749, MIT) : seul son binaire N-API pour Windows est livré, dans resources/koffi/ ; son JavaScript n'est ni regroupé ni livré.
export const SHIPPED = ['electron', 'better-sqlite3-multiple-ciphers', 'koffi', 'react', 'react-dom', 'scheduler', 'zod', 'lucide-react', 'node-diff3', 'fflate', 'imapflow', 'sherpa-onnx-node', 'pdfjs-dist', 'echarts', '@svar-ui/react-gantt', 'lexical', '@lexical/rich-text', '@lexical/list', '@lexical/history', '@xyflow/react', '@dagrejs/dagre', '@fontsource-variable/inter', 'tesseract-wasm', '@tesseract.js-data/fra'];
// Police de l'interface (refonte visuelle, D-374) : Inter, sous licence SIL Open Font License 1.1. Licence propre aux
// polices : redistribution permise avec le logiciel, texte de licence joint (fichier d'avis tiers) ; seule restriction, ne
// pas vendre la police seule ni réutiliser son nom pour une version modifiée. Reconnue pour ce seul paquet, jamais ajoutée
// à PERMISSIVE.
export const FONT_OFL = new Set(['@fontsource-variable/inter']);
/** Licence acceptée pour un composant distribué : permissive, ou OFL-1.1 pour une police de `FONT_OFL`. */
export function licenceAcceptee(name, license) {
  return isPermissive(license) || (FONT_OFL.has(name) && license === 'OFL-1.1');
}
export const RUNTIME_ONLY = new Set(['electron']);
// Dépendance facultative installée mais jamais regroupée ni livrée (SCR-E5c, demande 2 de E5a) : `@napi-rs/canvas`
// (binaires natifs) ne sert à pdf.js que sous Node ; le rendu de l'interface utilise le canvas du navigateur. Exclue
// de la fermeture (elle et ses binaires par plate-forme) ; le contrôle du paquet de `build.mjs` refuse toujours un
// paquet regroupé hors des composants distribués, donc son entrée dans le paquet serait détectée.
export const NOT_BUNDLED = new Set(['@napi-rs/canvas']);

// Owner-approved ONE exception, 2026-10-13. This never changes PERMISSIVE or npm's shipped closure.
export const ONE_MPL_EXCEPTION = Object.freeze({
  version: '2.0.0', revision: 'fa4d7a044324af3bfe68727704a9789a08b36a3c',
  archive: 'sources/onenote-parser-fa4d7a0-patched.tar.gz',
  sha256: '52b709fdf18d7d28a2fcdf2ce9a72593b483dbb589ee3ba31d74e4b2c84ff6ca',
  licenseSha256: '1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5',
});

/** Checks the exact covered identities and links each dependency to delivered source and notices. */
export function oneLicenseProblems(graph, files) {
  if (!graph || graph.schema !== 'project-os-one-dependencies/1' ||
    Object.keys(graph).some((key) => !['schema', 'packages'].includes(key)) ||
    !Array.isArray(graph.packages) || !graph.packages.length || graph.packages.length > 1000) return ['ONE : inventaire de dépendances invalide.'];
  const indexed = new Map(files.map((file) => [file.path, file]));
  const problems = [], identities = new Set(), covered = new Set();
  // The local copies of Zlib and Unicode v3 permit commercial redistribution with preserved notices.
  // Recognition stays in this component; core_detect's legacy spelling is interpreted only at its audited checksum.
  const permissive = new Set([...PERMISSIVE, 'Zlib', 'Unicode-3.0']);
  for (const pkg of graph.packages) {
    if (!pkg || typeof pkg.name !== 'string' || typeof pkg.version !== 'string' ||
      typeof pkg.license !== 'string' || typeof pkg.source !== 'string' ||
      !/^[a-f0-9]{64}$/.test(pkg.sha256 ?? '') || !Array.isArray(pkg.notices) || !pkg.notices.length ||
      Object.keys(pkg).some((key) => !['name', 'version', 'license', 'source', 'sha256', 'revision', 'archive', 'notices'].includes(key))) {
      problems.push('ONE : entrée de licence invalide.'); continue;
    }
    const identity = `${pkg.name}@${pkg.version}`;
    if (identities.has(identity)) problems.push('ONE : identité de dépendance dupliquée.');
    identities.add(identity);
    const source = indexed.get(pkg.archive);
    if (!source || source.role !== 'source') problems.push(`ONE : sources absentes pour ${identity}.`);
    if (pkg.notices.some((path) => indexed.get(path)?.role !== 'license')) problems.push(`ONE : notices absentes pour ${identity}.`);
    if (pkg.license === 'MPL-2.0') {
      if (!['onenote_parser', 'onenote_parser-macros'].includes(pkg.name) ||
        pkg.version !== ONE_MPL_EXCEPTION.version || pkg.revision !== ONE_MPL_EXCEPTION.revision ||
        pkg.archive !== ONE_MPL_EXCEPTION.archive || pkg.sha256 !== ONE_MPL_EXCEPTION.sha256 ||
        source?.sha256 !== ONE_MPL_EXCEPTION.sha256 ||
        !pkg.notices.includes('licenses/MPL-2.0.txt') ||
        indexed.get('licenses/MPL-2.0.txt')?.sha256 !== ONE_MPL_EXCEPTION.licenseSha256) problems.push(`ONE : exception MPL non applicable à ${identity}.`);
      else covered.add(pkg.name);
    } else {
      const legacy = pkg.name === 'core_detect' && pkg.version === '1.0.0' &&
        pkg.sha256 === '7f8f80099a98041a3d1622845c271458a2d73e688351bf3cb999266764b81d48' &&
        pkg.license === 'MIT/Apache-2.0';
      if (!isPermissive(legacy ? 'MIT OR Apache-2.0' : pkg.license, permissive)) problems.push(`ONE : licence non autorisée pour ${identity}.`);
    }
  }
  if (covered.size !== 2) problems.push('ONE : sources exactes des deux composants MPL obligatoires.');
  return problems;
}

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
    if (NOT_BUNDLED.has(name)) return;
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
// BAO-6 : fichiers seulement (un dossier `licenses/` porte le même préfixe) ; les licences des sous-composants rangées
// dans ce dossier (ex. `echarts/licenses/LICENSE-d3`) sont reprises après celles de la racine.
// Relance 1 : un fichier de licence peut être un lien symbolique ; il est lu s'il mène à un fichier (pas à un dossier).
function licenseTexts(dir, license) {
  const isFileAt = (base, d) => d.isFile() || (d.isSymbolicLink() && statSync(join(base, d.name), { throwIfNoEntry: false })?.isFile() === true);
  const isLicence = (base) => (d) => isFileAt(base, d) && /^(licen[cs]e|copying|notice)/i.test(d.name);
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = entries.filter(isLicence(dir)).map((d) => d.name).sort();
  const hasSub = entries.some((d) => d.isDirectory() && d.name === 'licenses');
  const subFiles = hasSub ? readdirSync(join(dir, 'licenses'), { withFileTypes: true }).filter(isLicence(join(dir, 'licenses'))).map((d) => join('licenses', d.name)).sort() : [];
  const permissiveFile = files.find((f) => /\.mit$/i.test(f));
  const chosen = / OR /i.test(license) && permissiveFile ? [permissiveFile] : [...files, ...subFiles];
  return chosen.map((f) => readFileSync(join(dir, f), 'utf8').trim());
}

// BAO-3 (relance 1, passage borné accordé pour I4) : paquets `@svar-ui/*` **livrés** (regroupés) sans aucun fichier de licence, MIT d'après leur
// `package.json`, du même auteur (XB Software) que `@svar-ui/react-gantt`. L'avis livré leur associe le texte MIT de
// `@svar-ui/react-gantt/license.txt` (empreinte contrôlée par tests/unit/bao3-avis-licence.test.ts).
// OPS-R02 (audit du 2026-12-17) : la liste fermée « nom@version » rendait rouge toute montée corrective de SVAR proposée
// par Dependabot. La reprise vaut désormais pour tout paquet de l'espace `@svar-ui/` (éditeur unique, XB Software ; la
// garde bao3-garde-licence exige MIT pour chacun et refuse tout paquet PRO ou commercial) dont le `package.json` dit MIT ;
// un paquet d'un autre espace, ou d'une autre licence, garde « (aucun fichier de licence dans le paquet) ».
export const SVAR_LICENSE_SOURCE = '@svar-ui/react-gantt';
export const SVAR_SCOPE = '@svar-ui/';

/** Vrai si le texte MIT de SVAR peut être repris pour ce paquet (espace @svar-ui, licence MIT déclarée). */
export function borrowsSvarLicense(name, license) {
  return license === 'MIT' && typeof name === 'string' && name.startsWith(SVAR_SCOPE) && name !== SVAR_LICENSE_SOURCE;
}

/** Texte MIT de SVAR repris pour un paquet `@svar-ui/*` MIT sans fichier de licence, ou `null`. */
function svarBorrowedText(name, license, entries) {
  if (!borrowsSvarLicense(name, license)) return null;
  const source = entries.find((x) => x.name === SVAR_LICENSE_SOURCE);
  const found = source ? null : resolvePackage(SVAR_LICENSE_SOURCE, process.cwd());
  const dir = source?.dir ?? found?.dir;
  if (!dir || !existsSync(join(dir, 'license.txt'))) return null;
  const version = source?.version ?? found?.p.version;
  return `(aucun fichier de licence dans le paquet ; texte MIT de XB Software repris de ${SVAR_LICENSE_SOURCE}@${version}/license.txt)\n\n${readFileSync(join(dir, 'license.txt'), 'utf8').trim()}`;
}

/** Texte du fichier d'avis tiers pour les paquets regroupés (une entrée par nom et version). */
export function noticesText(entries) {
  const seen = new Set();
  const blocks = [];
  const all = [...entries];
  for (const e of [...all].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const key = `${e.name}@${e.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const texts = licenseTexts(e.dir, e.license);
    blocks.push(`${key} — ${e.license}\n\n${texts.length ? texts.join('\n\n') : (svarBorrowedText(e.name, e.license, all) ?? '(aucun fichier de licence dans le paquet)')}`);
  }
  return `Project OS — avis des composants tiers regroupés dans l'application\n\nElectron et Chromium : voir LICENSE.electron.txt et LICENSES.chromium.html à côté de l'exécutable.\n\n${blocks.join(`\n\n${'-'.repeat(78)}\n\n`)}\n`;
}
