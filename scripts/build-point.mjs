// Construit l'entrée empaquetée du point de synchronisation (chantier O, UC-42, lot C6) dans dist/point/ :
//   dist/point/point.js        point du chantier K enveloppé par le lanceur de O (src/backend/point-admin/launcher.ts)
//   dist/point/point-admin.js  sauvegarde, restauration, empreinte du certificat (src/backend/point-admin/cli.ts)
// Ne supprime rien d'autre que dist/point ; indépendant de scripts/build.mjs (à appeler après lui, demande O-2).
// Lancement : `node dist/point/point.js` (Node >= 22.13) ou l'exécutable de l'application avec ELECTRON_RUN_AS_NODE=1.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
// Cible : dist/point par défaut (appel de scripts/build.mjs, O-2). Autre cible (revues MC10-O-8, MC11-O-8, MC12-O-1) :
// - dans le dépôt : seulement un sous-dossier strict de dist/ (vidé puis reconstruit) ; jamais dist lui-même ;
// - hors du dépôt : seulement, pour les essais, un dossier absent ou vide sous le dossier temporaire du système (rien
//   n'y est supprimé ; jamais empaqueté). Un dépôt lui-même placé sous le dossier temporaire reste régi par la
//   première règle.
const out = process.argv[2] ?? join('dist', 'point');
const within = (root) => {
  const rel = relative(resolve(root), resolve(out));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};
const strictlyWithin = (root) => within(root) && resolve(root) !== resolve(out);
const accepted = within('.')
  ? strictlyWithin('dist')
  : strictlyWithin(tmpdir()) && (!existsSync(out) || readdirSync(out).length === 0);
if (!accepted) {
  console.error(`Cible refusée : ${out} (un sous-dossier de dist/, ou hors du dépôt un dossier temporaire absent ou vide, est attendu).`);
  process.exit(64);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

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

await build({ ...common, entryPoints: ['src/backend/point-admin/launcher.ts'], outfile: join(out, 'point.js') });
await build({ ...common, entryPoints: ['src/backend/point-admin/cli.ts'], outfile: join(out, 'point-admin.js') });
writeFileSync(join(out, 'package.json'), JSON.stringify({ name: 'project-os-point', version: pkg.version, private: true, main: 'point.js', engines: { node: '>=22.13' } }, null, 2) + '\n');
console.log(`Point construit : ${out}/`);
