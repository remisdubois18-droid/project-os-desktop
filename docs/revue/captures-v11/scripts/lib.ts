/** Aides communes aux scripts de pilotage V11c (captures JPEG ~70, fenêtre 1280×800, journal des étapes). Hors suite de tests. */
import type { ElectronApplication, Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../../../src/core/contracts/bridge';
import { launch as baseLaunch, type LaunchOptions, type Sandbox } from '../../../../tests/e2e/app';

export const OUT = resolve(__dirname, '..');
export const LOG = join(OUT, 'journal-pilotage.log');
mkdirSync(OUT, { recursive: true });

export function log(line: string): void {
  console.log(line);
  appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`);
}

export async function launch(s: Sandbox, o: LaunchOptions = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const r = await baseLaunch(s, o);
  r.page.setDefaultTimeout(8000);
  await fit(r.app);
  return r;
}

/** Fenêtre principale à 1280×800 (taille de contenu). */
export async function fit(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) { w.setContentSize(1280, 800); w.center(); }
  });
}

export async function snap(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 70 });
  log(`CAPTURE ${name}.jpg`);
}

/** Étape tolérante : une erreur est journalisée (message réel) et le pilotage continue. */
export async function step<T>(label: string, fn: () => Promise<T>, page?: Page, failShot?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    log(`OK    ${label}`);
    return r;
  } catch (e) {
    log(`ECHEC ${label} :: ${String((e as Error).message).split('\n').slice(0, 4).join(' | ')}`);
    if (page && failShot) await snap(page, failShot).catch(() => undefined);
    return undefined;
  }
}

export async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

export async function createSpace(page: Page, s: Sandbox, name: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.locator('.sidebar-ws-name').waitFor();
}

/** Amène l'élément en haut de la zone visible puis capture. */
export async function snapAt(page: Page, name: string, target: import('@playwright/test').Locator, block: 'start' | 'end' | 'center' = 'start'): Promise<void> {
  await target.first().evaluate((e, b) => (e as unknown as { scrollIntoView(o: object): void }).scrollIntoView({ block: b }), block);
  await snap(page, name);
}
