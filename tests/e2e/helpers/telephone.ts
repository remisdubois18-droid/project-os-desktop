/** Pages à emporter essayées à la taille d'un téléphone, dans un navigateur sans réseau ni Project OS (D-1130, D-1406). */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import { decrire, graves, mesurerAccessibilite } from './accessibilite';

/** Réponses données d'avance aux fenêtres « Ouvrir » et « Enregistrer sous ». */
export const repondre = (app: ElectronApplication, open: string | null, save: string | null) =>
  app.evaluate(
    ({ dialog }, { open, save }) => {
      const d = dialog as unknown as Record<string, unknown>;
      d.showOpenDialog = async () => (open ? { canceled: false, filePaths: [open] } : { canceled: true, filePaths: [] });
      d.showSaveDialog = async () => (save ? { canceled: false, filePath: save } : { canceled: true });
    },
    { open, save },
  );

/** Un navigateur ordinaire, hors réseau, à la taille d'un téléphone ; ce qu'il enregistre va dans `to`. */
export async function telephone(dir: string, file: string, to: string, use: (page: Page, another: () => Promise<Page>) => Promise<void>): Promise<void> {
  const main = join(dir, 'telephone.cjs');
  writeFileSync(
    main,
    `const { app, BrowserWindow, session } = require('electron');
    app.setPath('userData', ${JSON.stringify(join(dir, 'telephone'))});
    app.whenReady().then(() => {
      session.defaultSession.enableNetworkEmulation({ offline: true });
      session.defaultSession.on('will-download', (_e, item) => item.setSavePath(${JSON.stringify(to)}));
      global.ouvrir = () => new BrowserWindow({ width: 390, height: 844, useContentSize: true, webPreferences: { sandbox: true, contextIsolation: true } }).loadFile(${JSON.stringify(file)});
      global.ouvrir();
    });`,
  );
  const browser = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), main], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } as Record<string, string> });
  try {
    const errors: string[] = [];
    const watched = (page: Page) => {
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      return page;
    };
    await use(watched(await browser.firstWindow()), async () => {
      const opened = browser.waitForEvent('window');
      await browser.evaluate(() => (globalThis as unknown as { ouvrir: () => void }).ouvrir());
      return watched(await opened);
    });
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}

export async function tientEtSeLit(page: Page): Promise<void> {
  expect(await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')).toBe(0);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await mesurerAccessibilite(page);
    expect(graves(violations), decrire(violations)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}
