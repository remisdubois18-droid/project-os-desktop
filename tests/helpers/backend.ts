/** Outils de test : application backend réelle sur un dossier temporaire. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackendApp, type BackendAppOptions } from '../../src/backend/app/backend-app';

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
        ...overrides,
      });
      apps.push(app);
      return app;
    },
    cleanup() {
      for (const a of apps) a.dispose();
      rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}
