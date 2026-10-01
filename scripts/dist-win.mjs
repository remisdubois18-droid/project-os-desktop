// Construit l'installateur Windows (NSIS, par utilisateur, sans droits administrateur).
// Sous Windows : aucun prérequis supplémentaire. Sous Linux (sessions Cloud) : Wine 32 et 64 bits est
// nécessaire pour générer le désinstalleur NSIS — voir scripts/cloud/install-wine.sh.
import { spawnSync } from 'node:child_process';

const run = (cmd, args, env = process.env) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });

let r = run('node', ['scripts/build.mjs']);
if (r.status !== 0) process.exit(r.status ?? 1);

const env = { ...process.env };
let cmd = 'npx';
let args = ['electron-builder', '--win', 'nsis', '--publish', 'never'];
if (process.platform !== 'win32') {
  const wine = spawnSync('wine', ['--version'], { encoding: 'utf8' });
  if (wine.status !== 0) {
    console.error('Wine est introuvable : exécutez « sudo bash scripts/cloud/install-wine.sh » (Linux) ou construisez sous Windows.');
    process.exit(1);
  }
  env.USE_SYSTEM_WINE = 'true';
  env.WINEDEBUG = '-all';
  if (!env.DISPLAY) {
    cmd = 'xvfb-run';
    args = ['-a', 'npx', ...args];
  }
}
r = run(cmd, args, env);
if (r.status !== 0) process.exit(r.status ?? 1);

// Inspection du paquet construit (MC25-L-1) : aucun fichier d'essai, racine de app.asar conforme.
r = run('node', ['scripts/check-package.mjs', 'release/win-unpacked']);
process.exit(r.status ?? 1);
