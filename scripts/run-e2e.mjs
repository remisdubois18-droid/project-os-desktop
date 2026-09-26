// Lance les tests de bout en bout ; sous Linux sans affichage, utilise un serveur X virtuel (xvfb-run).
import { spawnSync } from 'node:child_process';

const args = ['playwright', 'test', ...process.argv.slice(2)];
const needsXvfb = process.platform === 'linux' && !process.env.DISPLAY;
const cmd = needsXvfb ? 'xvfb-run' : 'npx';
const cmdArgs = needsXvfb ? ['-a', '--server-args=-screen 0 1440x900x24', 'npx', ...args] : args;
const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
