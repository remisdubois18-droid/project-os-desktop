/**
 * Chantier Q — configuration Playwright des parcours exploratoires et du banc du Studio (hors `npm run verify`).
 * PERF-N01 (D-414) : `npm run mesures` les lance À LA DEMANDE (avant une remise, par exemple) ; aucun passage programmé
 * ni récurrent (choix du propriétaire). Chiffres de référence : `docs/STATUS.md`, section « Mesures à la demande ».
 * Lancement **toujours par `scripts/run-e2e.mjs`** (son dossier temporaire reçoit HOME et XDG_*, puis est retiré) :
 * `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts`, ou avec un trousseau
 * réel : `sh tests/qualite/avec-trousseau.sh` (qui redirige aussi le cache de `npx`, `npm_config_cache`). Lancé
 * directement par `npx playwright test`, le dossier `pos-q-home-*` resterait dans le dossier temporaire du système.
 * Un test qui prouve une anomalie est marqué `test.fail()` : la suite reste verte et se retourne à la correction.
 */
import { defineConfig } from '@playwright/test';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Consigne commune 6 : tout parcours Electron écrit dans un dossier temporaire, jamais dans le HOME réel. Sans
// `avec-trousseau.sh` (qui redirige déjà), HOME et XDG_* sont redirigés ici, dans le dossier temporaire du passage
// créé et retiré par `scripts/run-e2e.mjs`.
if (!process.env.POS_QA_HOME) {
  const home = mkdtempSync(join(tmpdir(), 'pos-q-home-'));
  process.env.POS_QA_HOME = home;
  process.env.HOME = home;
  for (const [k, d] of [['XDG_CONFIG_HOME', '.config'], ['XDG_CACHE_HOME', '.cache'], ['XDG_DATA_HOME', '.local/share'], ['XDG_STATE_HOME', '.local/state'], ['XDG_RUNTIME_DIR', 'run']] as const) {
    process.env[k] = join(home, d);
    mkdirSync(process.env[k]!, { recursive: true, mode: 0o700 });
  }
}

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: '../../test-results/qualite',
  use: { trace: 'retain-on-failure' },
});
