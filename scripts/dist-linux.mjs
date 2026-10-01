// Construit le paquet Linux dépaqueté (`release/linux-unpacked`, recette et essais), puis l'inspecte (MC25-L-1).
// Le dossier dépaqueté est supprimé avant la construction : le contrôle ne lit jamais celui d'une construction
// précédente (MC26-COORD-P-3). Les options données après `--` vont à electron-builder (MC26-COORD-P-7).
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
const OUT = 'release/linux-unpacked';

let r = run('node', ['scripts/build.mjs']);
if (r.status !== 0) process.exit(r.status ?? 1);
rmSync(OUT, { recursive: true, force: true });
r = run('npx', ['electron-builder', '--linux', 'dir', '--publish', 'never', ...process.argv.slice(2)]);
if (r.status !== 0) process.exit(r.status ?? 1);
r = run('node', ['scripts/check-package.mjs', OUT]);
process.exit(r.status ?? 1);
