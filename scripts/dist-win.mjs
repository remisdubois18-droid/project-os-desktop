// Construit l'installateur Windows (NSIS, par utilisateur, sans droits administrateur).
// Sous Windows : aucun prérequis supplémentaire. Sous Linux (sessions Cloud) : Wine 32 et 64 bits est
// nécessaire pour générer le désinstalleur NSIS — voir scripts/cloud/install-wine.sh.
// La séquence (`distWin`) reçoit ses effets en paramètres : son ordre est tenu par un test sans construction
// (`tests/unit/dist-dossier-perime.test.ts`, MC26-COORD-P-13, PKG-1). Elle ne s'exécute que si ce fichier est le point d'entrée.
// L'installateur de la version courante (release/Project-OS-Setup-<version>.exe et son .blockmap) est retiré avant
// electron-builder, puis à toute sortie non nulle après son début (échec ou paquet refusé) : une fois electron-builder
// lancé, les sorties non acceptées sont retirées ; tout échec de retrait est signalé explicitement (PKG-1).
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { isEntryPoint } from './check-package.mjs';

export const UNPACKED = 'release/win-unpacked';

/**
 * Séquence de `npm run dist:win` ; rend le code de sortie.
 * @param {{
 *   run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => { status: number | null, error?: unknown, signal?: string | null },
 *   probe: (cmd: string, args: string[]) => { status: number | null, error?: unknown, signal?: string | null },
 *   rm: typeof rmSync,
 *   readFile: (path: string) => string,
 *   error: (message: string) => void,
 *   platform: NodeJS.Platform,
 *   env: NodeJS.ProcessEnv,
 * }} fx effets et environnement
 */
export function distWin({ run, probe, rm, readFile, error, platform, env: baseEnv }) {
  const passed = (result) => result?.status === 0 && result.error == null && result.signal == null;
  const failureCode = (result) => Number.isInteger(result?.status) && result.status > 0 && result.status <= 255 ? result.status : 1;
  let r;
  try { r = run('node', ['scripts/build.mjs']); }
  catch { error('Construction de l’application interrompue par une exception ; aucun nouvel installateur accepté.'); return 1; }
  if (!passed(r)) return failureCode(r);

  // Do not let malformed package metadata turn a cleanup filename into a path.
  // Validate before ANY deletion; only the current version's two artifacts are owned here.
  let version;
  try {
    version = JSON.parse(readFile('package.json')).version;
    if (typeof version !== 'string' || version.length > 160 || /[^0-9A-Za-z.+-]/.test(version) ||
        !/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(version)) throw new Error();
  } catch { error('Version de paquet invalide : aucun fichier supprimé, construction NSIS refusée.'); return 1; }
  const installer = [`release/Project-OS-Setup-${version}.exe`, `release/Project-OS-Setup-${version}.exe.blockmap`];
  const removeInstaller = () => {
    let complete = true;
    // A locked .exe must not prevent attempting to invalidate its blockmap as well.
    for (const f of installer) { try { rm(f, { force: true }); } catch { complete = false; } }
    return complete;
  };
  let unpackedRemoved = true;
  try { rm(UNPACKED, { recursive: true, force: true }); } catch { unpackedRemoved = false; }
  const oldInstallerRemoved = removeInstaller();
  if (!unpackedRemoved || !oldInstallerRemoved) {
    error('Nettoyage incomplet des sorties précédentes : construction NSIS refusée ; ne pas diffuser les fichiers résiduels.');
    return 1;
  }

  const env = { ...baseEnv };
  let cmd = 'npx';
  let args = ['electron-builder', '--win', 'nsis', '--publish', 'never'];
  if (platform !== 'win32') {
    let wine;
    try { wine = probe('wine', ['--version']); }
    catch { error('Vérification Wine interrompue par une exception ; aucun nouvel installateur accepté.'); return 1; }
    if (!passed(wine)) {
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

  let accepted = false, code = 1, message = '';
  try {
    r = run(cmd, args, env);
    if (!passed(r)) {
      code = failureCode(r);
      const cause = r?.status == null || r?.error != null || r?.signal != null ? 'processus interrompu ou non lancé' : `code ${r.status}`;
      message = `Installateur retiré : electron-builder a échoué (${cause}) ; ${installer[0]} et son .blockmap, s’ils ont été écrits, ne sont pas conservés car ils n’ont pas été inspectés.`;
    } else {
      // The existing package inspector remains the mandatory gate; no checks are replaced.
      r = run('node', ['scripts/check-package.mjs', UNPACKED]);
      accepted = passed(r);
      code = accepted ? 0 : failureCode(r);
      if (!accepted) message = 'Installateur retiré : le paquet a été refusé par l’inspection.';
    }
  } catch {
    // A synchronous runner/inspector exception is a failure, never an acceptance.
    // No exception text is logged. Cleanup below occurs before the error callback.
    message = 'Construction ou inspection interrompue par une exception : installateur non accepté.';
    code = 1;
  }
  if (!accepted) {
    if (!removeInstaller()) {
      error('Nettoyage incomplet après échec : installateur non accepté ; ne pas diffuser les fichiers résiduels.');
      return 1;
    }
    error(message);
  }
  return code;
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
