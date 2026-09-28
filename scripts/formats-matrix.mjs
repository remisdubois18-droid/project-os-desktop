// Régénère la matrice des formats `docs/formats/MATRICE.md` à partir des déclarations (demande L-3) : à lancer par qui
// intègre ; le test `tests/unit/formats-matrix.test.ts` échoue ensuite si la matrice commitée diffère.
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['vitest', 'run', 'tests/unit/formats-matrix.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, UPDATE_FORMATS_MATRIX: '1' },
});
process.exit(r.status ?? 1);
