// Construit l'entrée empaquetée du point de synchronisation (chantier O, UC-42, lot C6) dans dist/point/ :
//   dist/point/point.js        point du chantier K enveloppé par le lanceur de O (src/backend/point-admin/launcher.ts)
//   dist/point/point-admin.js  sauvegarde, restauration, empreinte du certificat (src/backend/point-admin/cli.ts)
// Ne supprime rien d'autre que dist/point ; indépendant de scripts/build.mjs (à appeler après lui, demande O-2).
// Lancement : `node dist/point/point.js` (Node >= 22.13) ou l'exécutable de l'application avec ELECTRON_RUN_AS_NODE=1.
import { build } from 'esbuild';
import { lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { oneManifestPins } from './one-manifest-pins.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const onePins = await oneManifestPins();
/*
 * Cible (revues MC10-O-8 à MC16-O-6 ; choix réversible, à revoir : règle **fermée** plutôt qu'une résolution générale
 * des chemins, plus simple à garantir sur tous les systèmes) :
 * - sans argument : `dist/point` (appel de scripts/build.mjs, O-2) ;
 * - `dist/<nom>` : un seul segment sûr, `dist` vrai dossier du dépôt (jamais un lien), `<nom>` absent ou vrai dossier
 *   (jamais un lien), vidé puis reconstruit ;
 * - hors du dépôt, pour les essais : `<dossier>/<nom>` absolu, sans segment `.` ni `..`, où `<dossier>` existe, est
 *   sous le dossier temporaire du système (chemins réels), hors du dépôt, et `<nom>` est **absent** : rien n'est jamais
 *   supprimé hors du dépôt.
 * Tout le reste est refusé (sortie 64, message).
 */
const arg = process.argv[2] ?? 'dist/point';
const refuse = (why) => {
  console.error(`Cible refusée : ${arg} (${why}).`);
  process.exit(64);
};
// Nom sûr : un seul segment, caractères simples, ni « . » ni « .. », au plus 255 octets (MC16-O-6), aucun séparateur
// (barre oblique ni antislash, quel que soit le système : MC16-O-4).
const SAFE = /^(?!\.{1,2}$)[A-Za-z0-9._-]+$/;
// Noms que Windows normalise ou réserve (MC17-O-4) : point final, nom fait de points, noms de périphériques avec ou
// sans extension.
// `COM0` et `LPT0` refusés **par prudence** (MC18-O-4, MC19-O-1 : absents de la liste de Microsoft lue par la revue
// MC19 le 2026-10-01, `MicrosoftDocs/win32` à `e103fa4` ; refuser deux noms de plus est sans coût ; choix réversible).
const WINDOWS_UNSAFE = /(^\.+$)|(\.$)|^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const safeName = (n) => SAFE.test(n) && !WINDOWS_UNSAFE.test(n) && Buffer.byteLength(n) <= 255;
const kind = (p) => {
  try {
    const st = lstatSync(p);
    return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'other';
  } catch (e) {
    if (e?.code === 'ENOENT') return 'absent';
    if (e?.code === 'ENAMETOOLONG') refuse('nom trop long');
    return 'other';
  }
};
// Dépôt protégé : celui du script (MC18-O-3), et le script se lance depuis sa racine (chemins relatifs d'esbuild).
const repo = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
if (realpathSync.native(process.cwd()) !== repo) refuse('lancez le script depuis la racine de son dépôt');
const within = (root, p) => {
  const rel = relative(root, p);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

let target;
const m = /^dist[/]([^/\\]+)[/]?$/.exec(arg);
if (m) {
  if (!safeName(m[1])) refuse('nom de dossier non admis : un seul segment, lettres, chiffres, « . », « _ », « - », 255 octets au plus');
  // `dist` : vrai dossier du dépôt, jamais un lien (MC16-O-2) ; créé s'il est absent.
  const distKind = kind(join(repo, 'dist'));
  if (distKind === 'link' || distKind === 'other') refuse('dist doit être un vrai dossier du dépôt, jamais un lien ni un fichier');
  // Créé s'il est absent ; laissé (vide) si la construction échoue : dist/ est partagé avec scripts/build.mjs (MC19-O-3).
  if (distKind === 'absent') mkdirSync(join(repo, 'dist'));
  if (realpathSync.native(join(repo, 'dist')) !== join(repo, 'dist')) refuse('dist doit être un vrai dossier du dépôt');
  target = join(repo, 'dist', m[1]);
  // Seconde garde, indépendante de l'expression des noms (MC17-O-1) : enfant direct de dist.
  if (dirname(target) !== join(repo, 'dist') || basename(target) !== m[1]) refuse('la cible doit être un dossier directement sous dist/');
  const k = kind(target);
  if (k === 'link' || k === 'other') refuse('la cible doit être un vrai dossier, jamais un lien ni un fichier');
} else {
  if (!isAbsolute(arg)) refuse('attendu : dist/<nom>, ou un chemin absolu dans le dossier temporaire du système, hors du dépôt');
  // Chemin écrit tel quel, sans segment « . » ni « .. » (recette Windows RW-O-3 ; choix réversible, à revoir) : Windows
  // résout « .. » sur le chemin écrit avant les liens, Linux après ; refusé sur tous les systèmes pour un même résultat.
  if (arg.split(/[/\\]/).some((s) => s === '.' || s === '..')) refuse('hors de dist/, chemin sans segment « . » ni « .. » (écrivez le chemin direct)');
  const name = basename(arg);
  if (!safeName(name)) refuse('nom de dossier non admis : un seul segment, lettres, chiffres, « . », « _ », « - », 255 octets au plus');
  let parent;
  try {
    parent = realpathSync.native(dirname(arg));
  } catch {
    refuse('le dossier parent doit exister');
  }
  if (kind(parent) !== 'dir') refuse('le dossier parent doit être un dossier');
  const tmp = realpathSync.native(tmpdir());
  // Hors du dépôt, et ne contenant pas le dépôt (MC16-O-2) ; strictement sous le dossier temporaire.
  if (within(repo, parent) || within(parent, repo)) refuse('hors de dist/, aucune cible dans le dépôt ni qui le contient');
  if (!within(tmp, parent)) refuse('hors de dist/, seul le dossier temporaire du système est admis');
  target = join(parent, name);
  if (kind(target) !== 'absent') refuse('hors de dist/, la cible doit être absente (rien n’est supprimé hors du dépôt)');
}

// Troisième garde, commune aux deux règles (MC17-O-1) : jamais le dépôt ni un dossier qui le contient.
if (within(target, repo)) refuse('la cible ne peut pas être le dépôt ni un dossier qui le contient');

// Action sur le chemin contrôlé (MC14-O-1) ; le chemin réellement écrit est affiché (MC16-O-4).
rmSync(target, { recursive: true, force: true });
mkdirSync(target);

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  // Le point n'utilise jamais Electron ; le marquer externe garde le bundle construisible si un import l'atteint.
  external: ['electron'],
  logLevel: 'warning',
  define: { 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version), __PROJECT_OS_ONE_MANIFEST_PINS__: JSON.stringify(onePins) },
};

try {
  await build({ ...common, entryPoints: ['src/backend/point-admin/launcher.ts'], outfile: join(target, 'point.js') });
  await build({ ...common, entryPoints: ['src/backend/point-admin/cli.ts'], outfile: join(target, 'point-admin.js') });
  writeFileSync(join(target, 'package.json'), JSON.stringify({ name: 'project-os-point', version: pkg.version, private: true, main: 'point.js', engines: { node: '>=22.13' } }, null, 2) + '\n');
} catch (e) {
  // Construction échouée : la cible créée par ce script est retirée (MC18-O-3), jamais un point à moitié construit.
  rmSync(target, { recursive: true, force: true });
  console.error(`Construction du point échouée : ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
console.log(`Point construit : ${target}`);
