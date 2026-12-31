// Refait les images du guide d'un seul geste : construit l'application, joue les parcours d'écran qui les prennent, les réduit et
// contrôle le résultat.
// Usage : node scripts/guide-captures.mjs [--liste] [--sans-construire] [--seulement <image,image>] [--ensemble <n>]
//   --liste            : dit quel parcours prend chaque image citée, sans rien lancer ; sort en erreur s'il en manque un.
//   --sans-construire  : `dist/` est déjà à jour.
//   --seulement        : rejoue seulement les parcours de ces images ; les autres images du guide ne bougent pas.
//   --ensemble         : parcours menés en même temps (par défaut : la moitié des processeurs, 6 au plus).
// `CHROMIUM=<navigateur>` si celui de Playwright n'est pas installé (voir `docs/guide/reduire-captures.mjs`).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const guide = join(racine, 'docs', 'guide');
const parcours = join(racine, 'tests', 'e2e');
const ecrans = join(racine, 'test-results', 'screens');
const option = (nom) => process.argv.includes(nom);
const valeur = (nom) => (process.argv.includes(nom) ? (process.argv[process.argv.indexOf(nom) + 1] ?? '') : null);

/** Images dont le parcours compose le nom : il n'est écrit nulle part en entier. */
const COMPOSEES = [[/^d348-02-/, 'd348-cinq-parties.spec.ts']];

/** Images citées par les chapitres et par le guide du Studio. */
export function imagesCitees(dossier = guide) {
  const pages = [dossier, join(dossier, 'studio')].flatMap((d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => join(d, f)) : []));
  return [...new Set(pages.flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/\((?:\.\.\/)?images\/([a-z0-9-]+)\.webp\)/g)].map((m) => m[1])))].sort();
}

/** Parcours qui prend chaque image : celui où son nom est écrit entre guillemets. */
export function parcoursDesImages(noms, dossier = parcours) {
  const sources = readdirSync(dossier).filter((f) => f.endsWith('.spec.ts')).map((f) => [f, readFileSync(join(dossier, f), 'utf8')]);
  const trouves = new Map();
  const inconnues = [];
  for (const nom of noms) {
    const compose = COMPOSEES.find(([motif]) => motif.test(nom))?.[1];
    const fichier = compose ?? sources.find(([, texte]) => ["'", '"', '`'].some((g) => texte.includes(`${g}${nom}${g}`)))?.[0];
    if (fichier) trouves.set(nom, fichier);
    else inconnues.push(nom);
  }
  return { trouves, inconnues };
}

const lancer = (args, env = {}) => spawnSync('node', args, { cwd: racine, stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;

/** Un parcours, son dossier de sortie à part : Playwright vide le sien au départ, et `test-results/screens` est commun. */
const jouer = (fichier, sortie) =>
  new Promise((fini) => {
    const debut = Date.now();
    // `LANGUAGE` : une date vide s'écrit « jj/mm/aaaa », comme sur un Windows français.
    const p = spawn('node', ['scripts/run-e2e.mjs', `tests/e2e/${fichier}`, '--trace', 'off', '--output', join(sortie, fichier)], { cwd: racine, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LANGUAGE: 'fr' } });
    let dit = '';
    for (const flux of [p.stdout, p.stderr]) flux.on('data', (d) => (dit += d));
    p.on('close', (code) => {
      console.log(`${code === 0 ? '✓' : '✗'} ${fichier} (${Math.round((Date.now() - debut) / 1000)} s)`);
      if (code !== 0) console.log(dit.split('\n').slice(-40).join('\n'));
      fini();
    });
  });

async function principal() {
  const seulement = valeur('--seulement')?.split(',').filter(Boolean) ?? null;
  const citees = imagesCitees();
  const inconnu = seulement?.filter((n) => !citees.includes(n)) ?? [];
  if (inconnu.length > 0) throw new Error(`Images que le guide ne cite pas : ${inconnu.join(', ')}`);
  const { trouves, inconnues } = parcoursDesImages(seulement ?? citees);
  if (inconnues.length > 0) throw new Error(`Aucun parcours ne prend : ${inconnues.join(', ')}`);
  const fichiers = [...new Set(trouves.values())].sort();
  if (option('--liste')) {
    for (const f of fichiers) console.log(`${f} : ${[...trouves].filter(([, x]) => x === f).map(([n]) => n).join(', ')}`);
    console.log(`${trouves.size} images, ${fichiers.length} parcours.`);
    return;
  }
  if (!option('--sans-construire') && lancer(['scripts/build.mjs']) !== 0) throw new Error('La construction a échoué.');
  // Une ancienne image ne doit pas passer pour une neuve.
  mkdirSync(ecrans, { recursive: true });
  for (const nom of trouves.keys()) rmSync(join(ecrans, `${nom}.png`), { force: true });
  const absentes = () => [...trouves.keys()].filter((nom) => !existsSync(join(ecrans, `${nom}.png`)));
  const sortie = mkdtempSync(join(tmpdir(), 'guide-captures-'));
  const ensemble = Number(valeur('--ensemble') ?? Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2))));
  if (!Number.isInteger(ensemble) || ensemble < 1) throw new Error('--ensemble attend un nombre de parcours, à partir de 1.');
  // Le premier prépare Electron pour tous ; une image manquante a droit à un second essai, seul.
  const tour = async (liste, n) => {
    const file = [...liste];
    await Promise.all(Array.from({ length: Math.min(n, file.length) }, async () => {
      for (let f = file.shift(); f !== undefined; f = file.shift()) await jouer(f, sortie);
    }));
  };
  try {
    await tour(fichiers.slice(0, 1), 1);
    await tour(fichiers.slice(1), ensemble);
    const encore = [...new Set(absentes().map((nom) => trouves.get(nom)))];
    if (encore.length > 0) {
      console.log(`Second essai : ${encore.join(', ')}`);
      await tour(encore, 1);
    }
  } finally {
    rmSync(sortie, { recursive: true, force: true });
  }
  if (absentes().length > 0) throw new Error(`Images non prises : ${absentes().join(', ')}`);
  if (lancer(['docs/guide/reduire-captures.mjs', '900', '0.47', ...(seulement ? ['--seulement', seulement.join(',')] : [])]) !== 0) throw new Error('La réduction des images a échoué.');
  if (lancer(['scripts/check-captures.mjs']) !== 0 || lancer(['docs/guide/verifier-guide.mjs', '--sans-images']) !== 0) throw new Error('Le contrôle du guide a échoué.');
  console.log(`${trouves.size} images refaites. Ouvrez-les avant de les enregistrer : écran, légende et noms d'exemple.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await principal();
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
