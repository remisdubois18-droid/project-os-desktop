/** Essai du dossier partagé (flux « Essai dossier partagé », à la main) : hors de `npm test` et des vérifications des demandes. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  test: { include: ['tests/reseau/**/*.test.ts'], setupFiles: ['tests/setup-tmpdir.ts'], pool: 'forks', maxWorkers: 1, fileParallelism: false, testTimeout: 900_000, hookTimeout: 300_000 },
});
