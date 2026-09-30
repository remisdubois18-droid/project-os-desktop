// Construit le processus principal et le preload (esbuild) puis l'interface (Vite) dans dist/.
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

rmSync('dist', { recursive: true, force: true });

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['electron'],
  logLevel: 'warning',
};

// Version du logiciel figée à la construction (app.getVersion() dépend du mode de lancement).
await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', define: { 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version) } });
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' });
await viteBuild({ configFile: 'vite.config.mts', logLevel: 'warn' });
// Point de synchronisation hébergé sur ce poste (O-2) : dist/point, sans argument (cible limitée à dist/).
execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'inherit' });
console.log('Build terminé : dist/');
