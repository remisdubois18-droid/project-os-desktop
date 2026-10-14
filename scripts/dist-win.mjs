// Construit l'installateur Windows (NSIS, par utilisateur, sans droits administrateur).
// Sous Windows : aucun prérequis supplémentaire. Sous Linux (sessions Cloud) : Wine 32 et 64 bits est
// nécessaire pour générer le désinstalleur NSIS — voir scripts/cloud/install-wine.sh.
// La séquence (`distWin`) reçoit ses effets en paramètres : son ordre est tenu par un test sans construction
// (`tests/unit/dist-dossier-perime.test.ts`, MC26-COORD-P-13, PKG-1). Elle ne s'exécute que si ce fichier est le point d'entrée.
// L'installateur de la version courante (release/Project-OS-Setup-<version>.exe et son .blockmap) est retiré avant
// electron-builder, puis à toute sortie non nulle après son début (échec ou paquet refusé) : une fois electron-builder
// lancé, il ne reste que s'il a été inspecté et accepté (PKG-1).
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { isEntryPoint } from './check-package.mjs';
import { DISTRIBUTED_VERSIONS } from './distributed-versions.mjs';

export const UNPACKED = 'release/win-unpacked';

/**
 * Séquence de `npm run dist:win` ; rend le code de sortie.
 * @param {{
 *   run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => { status: number | null },
 *   probe: (cmd: string, args: string[]) => { status: number | null },
 *   rm: typeof rmSync,
 *   readFile: (path: string) => string,
 *   error: (message: string) => void,
 *   platform: NodeJS.Platform,
 *   env: NodeJS.ProcessEnv,
 * }} fx effets et environnement
 */
export function distWin({ run, probe, rm, readFile, error, platform, env: baseEnv }) {
  // Version déjà remise : refus avant toute construction (MC38-K36-6) — monter la version de package.json d'abord.
  const { version } = JSON.parse(readFile('package.json'));
  if (DISTRIBUTED_VERSIONS.includes(version)) {
    error(`Version ${version} déjà remise sous forme d'installateur : montez la version (package.json) avant de construire.`);
    return 1;
  }
  let r = run('node', ['scripts/build.mjs']);
  if (r.status !== 0) return r.status ?? 1;

  // Sorties d'une construction précédente supprimées avant electron-builder : le contrôle lit le dossier dépaqueté de cette
  // construction (MC26-COORD-P-3), et l'installateur trouvé ensuite dans release/ est celui de cette construction (PKG-1).
  rm(UNPACKED, { recursive: true, force: true });
  const installer = [`release/Project-OS-Setup-${version}.exe`, `release/Project-OS-Setup-${version}.exe.blockmap`];
  const removeInstaller = () => {
    for (const f of installer) rm(f, { force: true });
  };
  removeInstaller();

  const env = { ...baseEnv };
  let cmd = 'npx';
  let args = ['electron-builder', '--win', 'nsis', '--publish', 'never'];
  if (platform !== 'win32') {
    const wine = probe('wine', ['--version']);
    if (wine.status !== 0) {
      error('Wine est introuvable : exécutez « sudo bash scripts/cloud/install-wine.sh » (Linux) ou construisez sous Windows.');
      return 1;
    }
    env.USE_SYSTEM_WINE = 'true';
    env.WINEDEBUG = '-all';
    if (!env.DISPLAY) {
      cmd = 'xvfb-run';
      args = ['-a', 'npx', ...args];
    }
  }
  r = run(cmd, args, env);
  if (r.status !== 0) {
    // electron-builder peut écrire l'installateur puis échouer (ex. : écriture de latest.yml) : non inspecté, il est retiré (PKG-1).
    removeInstaller();
    const cause = r.status === null ? 'processus interrompu ou non lancé' : `code ${r.status}`;
    error(`Installateur retiré : electron-builder a échoué (${cause}) ; ${installer[0]} et son .blockmap, s’ils ont été écrits, ne sont pas conservés car ils n’ont pas été inspectés.`);
    return r.status ?? 1;
  }

  // Inspection du paquet construit (MC25-L-1) : aucun fichier d'essai, racine de app.asar conforme. Paquet refusé :
  // l'installateur produit est retiré, pour qu'il ne soit jamais diffusé (MC26-COORD-P-6).
  r = run('node', ['scripts/check-package.mjs', UNPACKED]);
  if (r.status !== 0) {
    removeInstaller();
    error('Installateur retiré : le paquet a été refusé par l’inspection.');
  }
  return r.status ?? 1;
}

if (isEntryPoint(import.meta.url)) {
  const run = (cmd, args, env = process.env) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  process.exit(
    distWin({
      run,
      probe: (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' }),
      rm: rmSync,
      readFile: (path) => readFileSync(path, 'utf8'),
      error: (message) => console.error(message),
      platform: process.platform,
      env: process.env,
    }),
  );
}
