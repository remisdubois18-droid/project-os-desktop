// Prépare le binaire d'Electron avant les essais (chantier E2E-ELEC). `npm ci --ignore-scripts` ne télécharge pas le
// binaire (`node_modules/electron/dist`) : sans cette étape, le premier `require('electron')` lance le téléchargement en
// plein essai et échoue ou dépasse le délai (« Electron failed to install correctly »).
// Idempotent : binaire prêt → une ligne, rien d'autre. Sinon exécute `node_modules/electron/install.js` (le seul à ouvrir le
// réseau, avec son contrôle de somme), attend la fin, vérifie le binaire et échoue avec un message clair si besoin.
// Usage : `node scripts/ensure-electron.mjs` ; appelé par `scripts/run-e2e.mjs` et par `pretest` (package.json).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Chemin du binaire attendu, selon la même règle que `node_modules/electron/index.js` ; `null` si `path.txt` manque. */
function cheminBinaire({ dossier, env, existe, lire }) {
  const fichier = join(dossier, 'path.txt');
  const nom = existe(fichier) ? lire(fichier).trim() : '';
  if (env.ELECTRON_OVERRIDE_DIST_PATH) return join(env.ELECTRON_OVERRIDE_DIST_PATH, nom || 'electron');
  return nom ? join(dossier, 'dist', nom) : null;
}

/**
 * @param {{ racine: string, env?: Record<string, string | undefined>, existe?: (p: string) => boolean,
 *   lire?: (p: string) => string, lancer?: (programme: string, args: string[]) => { status: number | null, error?: Error } }} dependances
 * @returns {{ code: number, message: string }}
 */
export function preparerElectron({
  racine,
  env = process.env,
  existe = existsSync,
  lire = (p) => readFileSync(p, 'utf-8'),
  lancer = (programme, args) => spawnSync(programme, args, { stdio: 'inherit' }),
  // Le téléchargement passe par le réseau de l'environnement, qui coupe parfois une connexion TLS en cours de route
  // (vu par V8b1 et V8b2 : une relance à la main réussissait aussitôt) : quelques tentatives avant d'échouer.
  tentatives = Math.max(1, Number(env.ELECTRON_ENSURE_ATTEMPTS) || 3),
  attendre = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
}) {
  const dossier = join(racine, 'node_modules', 'electron');
  const controle = () => {
    const chemin = cheminBinaire({ dossier, env, existe, lire });
    return chemin !== null && existe(chemin) ? chemin : null;
  };

  const present = controle();
  if (present !== null) return { code: 0, message: `Binaire d'Electron déjà prêt (${present}).` };

  const installateur = join(dossier, 'install.js');
  if (!existe(installateur)) {
    return { code: 1, message: `Binaire d'Electron absent et installateur introuvable (${installateur}) : lancer « npm ci --ignore-scripts » d'abord.` };
  }
  console.log("Binaire d'Electron absent : exécution de node_modules/electron/install.js (téléchargement, contrôle de somme compris).");
  let dernier = { code: 1, message: '' };
  for (let n = 1; n <= tentatives; n++) {
    const r = lancer(process.execPath, [installateur]);
    if (r.error) return { code: 1, message: `Échec : install.js d'Electron n'a pas pu être lancé (${r.error.message}).` };
    if (r.status === 0) {
      const prepare = controle();
      if (prepare !== null) return { code: 0, message: `Binaire d'Electron installé et prêt (${prepare})${n > 1 ? ` après ${n} tentatives` : ''}.` };
      dernier = { code: 1, message: `Échec : install.js d'Electron s'est terminé sans erreur mais le binaire reste absent (${join(dossier, 'dist')}). Supprimer node_modules/electron puis relancer « npm ci --ignore-scripts ».` };
    } else {
      dernier = { code: 1, message: `Échec : install.js d'Electron s'est terminé avec le code ${String(r.status)} (réseau ou contrôle de somme refusé ?). Le contrôle de somme n'est pas contourné ; corriger la cause puis relancer « node scripts/ensure-electron.mjs ».` };
    }
    if (n < tentatives) {
      const pause = 2000 * n;
      console.log(`Tentative ${n}/${tentatives} échouée : nouvelle tentative dans ${pause / 1000} s.`);
      attendre(pause);
    }
  }
  return { code: dernier.code, message: `${dernier.message} (${tentatives} tentative${tentatives > 1 ? 's' : ''} faite${tentatives > 1 ? 's' : ''}.)` };
}

/** Prépare le binaire du dépôt courant, journalise et rend le code de sortie. */
export function assurerElectron(racine = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  const r = preparerElectron({ racine });
  (r.code === 0 ? console.log : console.error)(r.message);
  return r.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(assurerElectron());
