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
const CORE_FORBIDDEN_GLOBALS = [/\bprocess\./, /\bwindow\./, /\bdocument\./, /\brequire\(/, /\bBuffer\b/];
// Exceptions nominatives à l'isolement des modules backend, chacune fixée par un contrat (fichier → fichier, jamais un
// module entier). `docs/CONTRACTS.md` §9.1 point 8 : le contrôle d'intégrité du journal (coordination) lit le relevé
// des lignes propres au poste retirées par la fonction exportée par K (un seul responsable, K14L-2) ; choix réversible
// R-42 du moment C MC36.
const MODULE_IMPORT_EXCEPTIONS = [['backend/modules/backup/audit.ts', 'backend/modules/sync/station.ts']];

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
      // Isolement des modules backend : modules/<a> n'importe que core et types.
      if (layer === 'backend' && from[1] === 'modules' && to[1] === 'modules' && from[2] !== 'registry.ts') {
        const a = from[2];
        const b = to[2];
        const pair = [from.join('/'), `${to.join('/')}${to.at(-1).endsWith('.ts') ? '' : '.ts'}`];
        const excepted = MODULE_IMPORT_EXCEPTIONS.some(([f, t]) => f === pair[0] && t === pair[1]);
        if (a !== b && !excepted && !['core', 'types.ts', 'types'].includes(b)) errors.push(`${where} : le module backend « ${a} » ne peut pas importer « ${b} »`);
      }
    } else if (!EXTERNAL[layer].some((re) => re.test(spec))) {
      errors.push(`${where} : dépendance « ${spec} » non autorisée dans la couche « ${layer} »`);
    }
  }
}

if (errors.length) {
  console.error(`Frontières d’architecture : ${errors.length} écart(s)\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('Frontières d’architecture : conformes.');
