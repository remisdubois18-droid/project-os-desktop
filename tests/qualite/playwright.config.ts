/**
 * Chantier Q — configuration Playwright des parcours exploratoires (hors `npm run verify`).
 * Lancement : `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts`, ou avec un
 * trousseau réel : `sh tests/qualite/avec-trousseau.sh`.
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
  for (const [k, d] of [['XDG_CONFIG_HOME', '.config'], ['XDG_CACHE_HOME', '.cache'], ['XDG_DATA_HOME', '.local/share'], ['XDG_STATE_HOME', '.local/state']] as const) {
    process.env[k] = join(home, d);
    mkdirSync(process.env[k]!, { recursive: true });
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
