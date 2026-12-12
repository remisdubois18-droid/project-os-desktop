// Construit le paquet Linux dépaqueté (`release/linux-unpacked`, recette et essais), puis l'inspecte (MC25-L-1).
// Le dossier dépaqueté est supprimé avant la construction : le contrôle ne lit jamais celui d'une construction
// précédente (MC26-COORD-P-3). Les options données après `--` vont à electron-builder (MC26-COORD-P-7).
// La séquence (`distLinux`) reçoit ses effets en paramètres : son ordre est tenu par un test sans construction
// (`tests/unit/dist-dossier-perime.test.ts`, MC26-COORD-P-13). Elle ne s'exécute que si ce fichier est le point d'entrée.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { isEntryPoint, isRecetteBuild } from './check-package.mjs';

export const OUT = 'release/linux-unpacked';

/**
 * Séquence de `npm run dist:linux` ; rend le code de sortie.
 * @param {string[]} argv options données à electron-builder
 * @param {{ run: (cmd: string, args: string[]) => { status: number | null }, rm: typeof rmSync }} fx effets
 */
export function distLinux(argv, { run, rm, env = process.env }) {
  let r = run('node', ['scripts/build.mjs']);
  if (r.status !== 0) return r.status ?? 1;
  rm(OUT, { recursive: true, force: true });
  // Paquet de recette (SEC-02, jamais diffusé) : débogueur de Node gardé pour Playwright ; RunAsNode reste coupé.
  const recette = isRecetteBuild(env) ? ['-c.electronFuses.enableNodeCliInspectArguments=true'] : [];
  r = run('npx', ['electron-builder', '--linux', 'dir', '--publish', 'never', ...recette, ...argv]);
  if (r.status !== 0) return r.status ?? 1;
  r = run('node', ['scripts/check-package.mjs', OUT]);
  return r.status ?? 1;
}

if (isEntryPoint(import.meta.url)) {
  const run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  process.exit(distLinux(process.argv.slice(2), { run, rm: rmSync }));
}
