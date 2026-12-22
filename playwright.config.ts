import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  // EFC-14 (audit du 21/12/2026) : un `test.only` oublié réduirait la campagne à un parcours sans alerte ; sur GitHub (CI), il
  // fait échouer le passage (Vitest fait de même par défaut, `allowOnly` faux quand CI est défini).
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  outputDir: 'test-results/artifacts',
  use: { trace: 'retain-on-failure' },
});
