// Construit l'installateur Windows (NSIS, par utilisateur, sans droits administrateur).
// Sous Windows : aucun prérequis supplémentaire. Sous Linux (sessions Cloud) : Wine 32 et 64 bits est
// nécessaire pour générer le désinstalleur NSIS — voir scripts/cloud/install-wine.sh.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

const run = (cmd, args, env = process.env) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });

let r = run('node', ['scripts/build.mjs']);
if (r.status !== 0) process.exit(r.status ?? 1);

// Dossier dépaqueté d'une construction précédente supprimé : le contrôle lit celui de cette construction (MC26-COORD-P-3).
rmSync('release/win-unpacked', { recursive: true, force: true });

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

// Inspection du paquet construit (MC25-L-1) : aucun fichier d'essai, racine de app.asar conforme. Paquet refusé :
// l'installateur produit est retiré, pour qu'il ne soit jamais diffusé (MC26-COORD-P-6).
r = run('node', ['scripts/check-package.mjs', 'release/win-unpacked']);
if (r.status !== 0) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  for (const f of [`release/Project-OS-Setup-${version}.exe`, `release/Project-OS-Setup-${version}.exe.blockmap`]) rmSync(f, { force: true });
  console.error('Installateur retiré : le paquet a été refusé par l’inspection.');
}
process.exit(r.status ?? 1);
