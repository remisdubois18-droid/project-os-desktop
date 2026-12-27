/** Pages de lecture en bac à sable (SAP-06, D-751) : observées dans l'application, ou chargées seules avec leurs vrais hôtes. */
import { _electron as electron, expect, type ElectronApplication } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface Observed {
  __pages: { url: string; prefs: Record<string, unknown>; visible: boolean }[];
  __services: string[];
  __alive: () => number;
}

/** Relève, dans le processus principal, les pages de lecture créées et les processus utilitaires lancés. */
export async function observe(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app: a, utilityProcess }) => {
    const g = globalThis as unknown as Observed;
    g.__pages = [];
    g.__services = [];
    const windows = new Set<{ isDestroyed(): boolean }>();
    g.__alive = () => [...windows].filter((w) => !w.isDestroyed()).length;
    a.on('browser-window-created', (_e, win) => {
      win.webContents.once('did-finish-load', () => {
        const url = win.webContents.getURL();
        if (!url.startsWith('pos-')) return;
        windows.add(win);
        const { sandbox: s, contextIsolation, nodeIntegration } = ((win.webContents as unknown as { getLastWebPreferences(): unknown }).getLastWebPreferences() ?? {}) as Record<string, unknown>;
        g.__pages.push({ url, prefs: { sandbox: s, contextIsolation, nodeIntegration }, visible: win.isVisible() });
      });
    });
    const fork = utilityProcess.fork.bind(utilityProcess);
    (utilityProcess as unknown as { fork: typeof fork }).fork = ((modulePath: string, args?: string[], options?: { serviceName?: string }) => {
      g.__services.push(options?.serviceName ?? '');
      return fork(modulePath, args, options as never);
    }) as typeof fork;
  });
}

export async function expectSealed(app: ElectronApplication, scheme: string): Promise<void> {
  const seen = await app.evaluate(() => {
    const g = globalThis as unknown as Observed;
    return { pages: g.__pages, services: g.__services };
  });
  const pages = seen.pages.filter((p) => p.url.startsWith(`${scheme}:`));
  expect(pages.length).toBeGreaterThan(0);
  for (const p of pages) expect(p).toMatchObject({ prefs: { sandbox: true, contextIsolation: true, nodeIntegration: false }, visible: false });
  expect(seen.services).toEqual([]);
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as Observed).__alive())).toBe(0);
}

/** Hôtes réels de l'application dans un Electron sans espace ni écran : les octets y entrent en base 64, l'issue en ressort. */
export async function launchHosts(): Promise<ElectronApplication> {
  const root = mkdtempSync(join(tmpdir(), 'pos-hotes-isoles-'));
  cpSync('dist/preload', join(root, 'preload'), { recursive: true });
  cpSync('dist/sealed', join(root, 'sealed'), { recursive: true });
  await build({
    stdin: {
      contents: `import { app, protocol } from 'electron';
import { convertXlsbInPage, readOdbInPage, readOneInPage } from './src/main/received-file-hosts';
import { SEALED_MODULES_SCHEME_PRIVILEGES } from './src/main/sealed-page';
protocol.registerSchemesAsPrivileged([SEALED_MODULES_SCHEME_PRIVILEGES]);
app.on('window-all-closed', () => undefined);
globalThis.__hosts = { convertXlsbInPage, readOdbInPage, readOneInPage };`,
      resolveDir: resolve('.'),
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
    outfile: join(root, 'main', 'main.js'),
  });
  const args = [`--user-data-dir=${join(root, 'profil')}`, join(root, 'main', 'main.js')];
  if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
  const app = await electron.launch({ args });
  await app.evaluate(({ app: a }) => a.whenReady().then(() => undefined));
  await observe(app);
  return app;
}
