// Vérifie les frontières d'architecture (docs/ARCHITECTURE.md) : dépendances autorisées entre
// couches et isolement des modules développés en parallèle. Échoue au moindre écart.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const ROOT = resolve('src');
const LAYERS = ['core', 'backend', 'main', 'preload', 'renderer'];
const INTERNAL = {
  core: ['core'],
  backend: ['core', 'backend'],
  main: ['core', 'backend', 'main'],
  preload: ['core', 'preload'],
  renderer: ['core', 'renderer'],
};
const EXTERNAL = {
  core: [/^zod$/],
  backend: [/^zod$/, /^node:/],
  main: [/^electron$/, /^node:/, /^zod$/],
  preload: [/^electron$/],
  renderer: [/^react$/, /^react-dom(\/client)?$/, /^react\/jsx-runtime$/],
};
// Bibliothèques reprises sur décision Q-23 du propriétaire (2026-10-06 ; revue de licence dans docs/DEPENDENCIES.md),
// permises seulement là où leur usage est prévu. Élargir une portée passe par une demande au coordinateur.
// - lucide-react : un seul fichier déclare les icônes employées (Q-22, règle 5 : jeu cohérent, relu d'un coup).
// - node-diff3 : fusion à trois points du brouillon partagé (R-48, lot L4), fonction pure (noyau ou backend).
// - imapflow, nodemailer : clients IMAP et SMTP des connecteurs de messagerie (chantier M).
const SCOPED_EXTERNAL = [
  { re: /^lucide-react$/, where: 'renderer/components/icons.tsx', allows: (f) => f === 'renderer/components/icons.tsx' },
  { re: /^node-diff3$/, where: 'core/ ou backend/', allows: (f) => f.startsWith('core/') || f.startsWith('backend/') },
  { re: /^(imapflow|nodemailer)$/, where: 'backend/modules/connectors/', allows: (f) => f.startsWith('backend/modules/connectors/') },
];
const CORE_FORBIDDEN_GLOBALS = [/\bprocess\./, /\bwindow\./, /\bdocument\./, /\brequire\(/, /\bBuffer\b/];
// Exceptions nominatives à l'isolement des modules backend, chacune fixée par un contrat : fichier → fichier, par
// `import { … }` des seuls noms permis (jamais `export … from`, `import *` ni import par défaut). `docs/CONTRACTS.md`
// §9.1 point 8 : le contrôle d'intégrité du journal (coordination) lit le relevé des lignes propres au poste retirées
// par la fonction exportée par K (un seul responsable, K14L-2) ; choix réversible R-42 du moment C MC36 (revue MC36-C-5).
const MODULE_IMPORT_EXCEPTIONS = [
  { from: 'backend/modules/backup/audit.ts', to: 'backend/modules/sync/station.ts', names: ['retiredStationEventRanges', 'RetiredStationEventRange'] },
];
// Texte du guide lu à la construction par l'Aide (U-9 (b), U-14 ; choix réversible R-42 du moment C MC73) : seuls les
// fichiers de `renderer/features/help/` importent un fichier `docs/guide/<nom>.md` suivi de `?raw` (texte seul, jamais
// de code ; ni sous-dossier ni autre extension).
const GUIDE_DIR = resolve('docs', 'guide');
function guideTextAllowed(layer, fromFile, spec, file) {
  if (layer !== 'renderer' || !fromFile.startsWith('renderer/features/help/') || !spec.endsWith('?raw')) return false;
  const target = resolve(dirname(file), spec.slice(0, -'?raw'.length));
  return dirname(target) === GUIDE_DIR && target.endsWith('.md');
}
const NAMED_IMPORT = /^\s*import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"][^'"]+['"]/;
function exceptionAllows(statement, fromFile, toFile) {
  const rule = MODULE_IMPORT_EXCEPTIONS.find((e) => e.from === fromFile && e.to === toFile);
  const named = rule && NAMED_IMPORT.exec(statement);
  if (!named) return false;
  const names = named[1].split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean);
  return names.length > 0 && names.every((n) => rule.names.includes(n));
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

const layerOf = (file) => relative(ROOT, file).split(sep)[0];
const segments = (file) => relative(ROOT, file).split(sep);
const IMPORT_RE = /^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)|\brequire\(\s*['"]([^'"]+)['"]\s*\)/gm;

const errors = [];
for (const file of walk(ROOT)) {
  const layer = layerOf(file);
  if (!LAYERS.includes(layer)) continue;
  const text = readFileSync(file, 'utf8');
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (layer === 'core') {
    for (const g of CORE_FORBIDDEN_GLOBALS) if (g.test(code)) errors.push(`${relative('.', file)} : le noyau pur ne doit pas utiliser ${g}`);
  }
  for (const m of code.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
    const where = relative('.', file);
    if (spec.startsWith('.')) {
      if (guideTextAllowed(layer, segments(file).join('/'), spec, file)) continue;
      const target = resolve(dirname(file), spec);
      const targetLayer = layerOf(target);
      if (!INTERNAL[layer].includes(targetLayer)) {
        errors.push(`${where} : la couche « ${layer} » ne peut pas importer « ${targetLayer} » (${spec})`);
        continue;
      }
      const from = segments(file);
      const to = segments(target);
      // Isolement des modules d'interface : features/<a> n'importe pas features/<b> (sauf projects, types, registry).
      if (layer === 'renderer' && from[1] === 'features' && to[1] === 'features' && from[2] !== 'registry.ts') {
        const a = from[2];
        const b = to[2];
        if (a !== b && !['projects', 'types.ts', 'types', 'registry.ts', 'registry'].includes(b)) errors.push(`${where} : le module d’interface « ${a} » ne peut pas importer « ${b} »`);
      }
      // Magasin des contenus de l'espace (C5, K-21 ; revues MC48-K-13 et MC51-BR-2) : construit seulement par
      // `backend/app/backend-app.ts`, une instance par session, quelle que soit la couche qui l'importerait ; les modules
      // passent par `ModuleContext.files`.
      const ownStore = from[0] === 'backend' && from[1] === 'content-store';
      if (to[0] === 'backend' && to[1] === 'content-store' && !ownStore && from.join('/') !== 'backend/app/backend-app.ts') {
        errors.push(`${where} : seul backend/app/backend-app.ts construit le magasin des contenus (${spec}) ; passer par ModuleContext.files`);
      }
      // Isolement des modules backend : modules/<a> n'importe que core et types.
      if (layer === 'backend' && from[1] === 'modules' && to[1] === 'modules' && from[2] !== 'registry.ts') {
        const a = from[2];
        const b = to[2];
        const excepted = exceptionAllows(m[0], from.join('/'), `${to.join('/')}${to.at(-1).endsWith('.ts') ? '' : '.ts'}`);
        if (a !== b && !excepted && !['core', 'types.ts', 'types'].includes(b)) errors.push(`${where} : le module backend « ${a} » ne peut pas importer « ${b} »`);
      }
    } else if (!EXTERNAL[layer].some((re) => re.test(spec))) {
      const scoped = SCOPED_EXTERNAL.find((e) => e.re.test(spec));
      if (scoped && scoped.allows(segments(file).join('/'))) continue;
      if (scoped) errors.push(`${where} : « ${spec} » n'est permis que dans ${scoped.where} (décision Q-23, docs/DEPENDENCIES.md)`);
      else errors.push(`${where} : dépendance « ${spec} » non autorisée dans la couche « ${layer} »`);
    }
  }
}

if (errors.length) {
  console.error(`Frontières d’architecture : ${errors.length} écart(s)\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('Frontières d’architecture : conformes.');
