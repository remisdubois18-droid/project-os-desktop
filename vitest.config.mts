import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/unit-web/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    setupFiles: ['tests/setup-tmpdir.ts'],
    environment: 'node',
    pool: 'forks',
    // Chaque worker écrit dans SQLite avec synchronous FULL. Sur Windows, une concurrence
    // bornée évite de saturer le disque pendant les essais de 500 appels des extensions.
    maxWorkers: process.platform === 'win32' ? 4 : undefined,
    testTimeout: 20_000,
    execArgv: ['--disable-warning=ExperimentalWarning'],
  },
});
