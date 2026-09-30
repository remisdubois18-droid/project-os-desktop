#!/usr/bin/env node
/**
 * Mesure du portefeuille dans le moteur d'Electron (lot R4 du chantier R, EC-19) : lance le banc
 * `tests/integration/portfolio-bench.test.ts` avec le Node intégré à Electron (`ELECTRON_RUN_AS_NODE=1`).
 * Usage : `node scripts/bench/portfolio-electron.mjs [tailles]`, par exemple `30x400,60x500` (défaut).
 * Sous Windows, même commande depuis le dépôt cloné (mesure du propriétaire) ; aucun réseau, données fictives.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const electron = require('electron'); // chemin de l'exécutable
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const sizes = process.argv[2] ?? '30x400,60x500';
const r = spawnSync(electron, [vitest, 'run', 'tests/integration/portfolio-bench.test.ts', '--reporter=verbose'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORTFOLIO_BENCH: '1', PORTFOLIO_BENCH_SIZES: sizes },
});
process.exit(r.status ?? 1);
