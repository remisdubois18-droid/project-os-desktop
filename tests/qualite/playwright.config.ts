/**
 * Chantier Q — configuration Playwright des parcours exploratoires (hors `npm run verify`).
 * Lancement : `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts`.
 * Un test qui prouve une anomalie est marqué `test.fail()` : la suite reste verte et se retourne à la correction.
 */
import { defineConfig } from '@playwright/test';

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
