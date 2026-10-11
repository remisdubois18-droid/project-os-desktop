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

/**
 * Options de lancement. `fakeMedia` (pré-câblage P3-3) : source audio simulée de Chromium
 * (`--use-fake-device-for-media-stream`), pour prouver la capture du micro sans micro réel ; la permission reste décidée
 * par l'application (micro accordé seulement pendant une capture armée par le module d'enregistrement).
 */
export interface LaunchOptions {
  fakeMedia?: boolean;
  /**
   * CH-87 : `PROJECT_OS_NO_KEYRING=1` — simule un poste sans trousseau système (coffre applicatif,
   * acceptation du risque) ; ignoré en empaqueté, aiguillage de développement seulement.
   */
  noKeyring?: boolean;
}

export async function launch(s: Sandbox, opts: LaunchOptions = {}): Promise<{ app: ElectronApplication; page: Page }> {
  // PROJECT_OS_E2E_EXECUTABLE : tester l'application empaquetée plutôt que les sources construites.
  const executablePath = process.env.PROJECT_OS_E2E_EXECUTABLE;
  const args = executablePath ? [] : [resolve('dist/main/main.js')];
  if (process.platform === 'linux') args.unshift('--no-sandbox');
  if (opts.fakeMedia) args.unshift('--use-fake-device-for-media-stream');
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces, ...(opts.noKeyring ? { PROJECT_OS_NO_KEYRING: '1' } : {}) },
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[renderer console]', m.text());
  });
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

/**
 * Capture d'écran du guide (`test-results/screens/<name>.png`). `hideNotifications` : les notifications éphémères
 * (`.toasts`) sont masquées sur la seule image, sans être fermées ni attendues (demande S-3, MC33-S-5 : notifications
 * empilées d'étapes précédentes qui couvrent l'écran). Par défaut, l'image montre l'écran tel quel (une notification
 * peut être le sujet de la capture).
 */
export async function shot(page: Page, name: string, options: { hideNotifications?: boolean } = {}): Promise<void> {
  await page.screenshot({
    path: `test-results/screens/${name}.png`,
    fullPage: false,
    ...(options.hideNotifications ? { style: '.toasts { visibility: hidden !important; }' } : {}),
  });
}

export function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
