import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: /pilote-.*\.ts/, timeout: 300_000, workers: 1, reporter: [['list']], outputDir: '/tmp/claude-0/prep/pw-out' });
