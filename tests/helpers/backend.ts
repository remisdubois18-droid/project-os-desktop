/** Outils de test : application backend réelle sur un dossier temporaire. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackendApp, type BackendAppOptions } from '../../src/backend/app/backend-app';
import { removeTreeSync } from '../../src/backend/util/files';

export interface TestEnv {
  root: string;
  settingsDir: string;
  workspacesDir: string;
  makeApp(overrides?: Partial<BackendAppOptions>): BackendApp;
  cleanup(): void;
}

export function testEnv(): TestEnv {
  const root = mkdtempSync(join(tmpdir(), 'pos-test-'));
  const apps: BackendApp[] = [];
  return {
    root,
    settingsDir: join(root, 'settings'),
    workspacesDir: join(root, 'workspaces'),
    makeApp(overrides = {}) {
      const app = new BackendApp({
        settingsDir: join(root, 'settings'),
        appName: 'Project OS',
        appVersion: '0.0.0-test',
        platform: process.platform,
        desktop: false,
        defaultWorkspacesDir: join(root, 'workspaces'),
        defaultUserName: 'Testeur',
        // Harnais seulement : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
        codeRequirement: 'off',
        ...overrides,
      });
      apps.push(app);
      return app;
    },
    cleanup() {
      for (const a of apps) a.dispose();
      // Pas de rmSync : sous le Node d'Electron (Windows, rejeu de la recette), il refuse les fichiers en lecture seule
      // que l'espace contient (magasin, versions). Reprises bornées pour un verrou passager (antivirus, indexation).
      for (let attempt = 1; ; attempt++) {
        try {
          removeTreeSync(root);
          break;
        } catch (e) {
          if (attempt >= 4) throw e;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100 * attempt);
        }
      }
    },
  };
}
