/** Lancement de l'application Electron réelle avec un profil et des espaces isolés. */
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface Sandbox {
  root: string;
  userData: string;
  workspaces: string;
}

export function sandbox(): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'pos-e2e-'));
  const s = { root, userData: join(root, 'userData'), workspaces: join(root, 'workspaces') };
  mkdirSync(s.workspaces, { recursive: true });
  return s;
}

export async function launch(s: Sandbox): Promise<{ app: ElectronApplication; page: Page }> {
  // PROJECT_OS_E2E_EXECUTABLE : tester l'application empaquetée plutôt que les sources construites.
  const executablePath = process.env.PROJECT_OS_E2E_EXECUTABLE;
  const args = executablePath ? [] : [resolve('dist/main/main.js')];
  if (process.platform === 'linux') args.unshift('--no-sandbox');
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces },
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[renderer console]', m.text());
  });
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: false });
}

export function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
