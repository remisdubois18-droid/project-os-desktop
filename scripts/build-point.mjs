// Construit l'entrée empaquetée du point de synchronisation (chantier O, UC-42, lot C6) dans dist/point/ :
//   dist/point/point.js        point du chantier K enveloppé par le lanceur de O (src/backend/point-admin/launcher.ts)
//   dist/point/point-admin.js  sauvegarde, restauration, empreinte du certificat (src/backend/point-admin/cli.ts)
// Ne supprime rien d'autre que dist/point ; indépendant de scripts/build.mjs (à appeler après lui, demande O-2).
// Lancement : `node dist/point/point.js` (Node >= 22.13) ou l'exécutable de l'application avec ELECTRON_RUN_AS_NODE=1.
import { build } from 'esbuild';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, parse, relative, sep } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
// Cible : dist/point par défaut (appel de scripts/build.mjs, O-2). Autre cible (revues MC10-O-8, MC11-O-8, MC12-O-1) :
// - dans le dépôt : seulement un sous-dossier strict de dist/ (vidé puis reconstruit) ; jamais dist lui-même ;
// - hors du dépôt : seulement, pour les essais, un dossier absent ou vide sous le dossier temporaire du système (rien
//   n'y est supprimé ; jamais empaqueté). Un dépôt lui-même placé sous le dossier temporaire reste régi par la
//   première règle.
const out = process.argv[2] ?? join('dist', 'point');
const refuse = (why) => {
  console.error(`Cible refusée : ${out} (${why}).`);
  process.exit(64);
};

/**
 * Chemin réel de `path`, segment par segment comme le système (MC13-O-1, MC14-O-1) : un lien est résolu **avant** un
 * `..` qui le suit (jamais de simplification textuelle) ; les segments absents sont ajoutés tels quels. Lien en boucle
 * ou pendant : refusé avec un message (MC14-O-3).
 */
function realPath(path) {
  const absolute = isAbsolute(path);
  let current = realpathSync.native(absolute ? parse(path).root : process.cwd());
  let missing = false;
  for (const seg of (absolute ? path.slice(parse(path).root.length) : path).split(/[\\/]+/)) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      current = dirname(current);
      continue;
    }
    const next = join(current, seg);
    if (missing) {
      current = next;
      continue;
    }
    let st;
    try {
      st = lstatSync(next);
    } catch {
      missing = true;
      current = next;
      continue;
    }
    if (st.isSymbolicLink()) {
      try {
        current = realpathSync.native(next);
      } catch (e) {
        refuse(e?.code === 'ELOOP' ? 'lien symbolique en boucle' : 'lien symbolique pendant ou illisible');
      }
    } else {
      current = next;
    }
  }
  return current;
}

// Sous Windows, les chemins se comparent sans tenir compte de la casse (MC14-O-2).
const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const target = realPath(out);
const inside = (root, strict) => {
  const rel = relative(fold(realPath(root)), fold(target));
  if (rel === '') return !strict;
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};
const accepted = inside('.', false)
  ? inside('dist', true)
  : inside(tmpdir(), true) && (!existsSync(target) || readdirSync(target).length === 0);
if (!accepted) refuse('un sous-dossier de dist/, ou hors du dépôt un dossier temporaire absent ou vide, est attendu');

// Action sur le chemin contrôlé, jamais sur le texte d'origine (MC14-O-1).
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  // Le point n'utilise jamais Electron ; le marquer externe garde le bundle construisible si un import l'atteint.
  external: ['electron'],
  logLevel: 'warning',
  define: { 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version) },
};

await build({ ...common, entryPoints: ['src/backend/point-admin/launcher.ts'], outfile: join(target, 'point.js') });
await build({ ...common, entryPoints: ['src/backend/point-admin/cli.ts'], outfile: join(target, 'point-admin.js') });
writeFileSync(join(target, 'package.json'), JSON.stringify({ name: 'project-os-point', version: pkg.version, private: true, main: 'point.js', engines: { node: '>=22.13' } }, null, 2) + '\n');
console.log(`Point construit : ${out}/`);
