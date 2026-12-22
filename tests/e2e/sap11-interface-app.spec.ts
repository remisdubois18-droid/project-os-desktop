/**
 * SAP-11 (audit du 21/12/2026) — interface servie par `app://project-os/` dans l'application assemblée :
 * - les deux fenêtres (principale, écran public) ne servent que leur page et leurs fichiers ; remontées, chemins encodés, autre
 *   hôte, fichier du poste et réseau refusés ;
 * - profil d'une version d'avant (interface ouverte par `file:`) : thème, copie de secours et zoom repris au premier lancement,
 *   anciennes valeurs effacées au second. Rejoué avec le fusible `GrantFileProtocolExtraPrivileges` coupé, comme dans l'application
 *   installée : l'ancienne page y perd l'accès à son stockage, que la reprise doit lire quand même.
 */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import cheminElectron from 'electron';
import { FuseV1Options, FuseVersion, flipFuses } from '@electron/fuses';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, moteurLocalAbsentEnv, sandbox, type Sandbox } from './app';

const EMPAQUETE = process.env.PROJECT_OS_E2E_EXECUTABLE;
/** Hors d'Electron, le paquet `electron` rend le chemin de son exécutable. */
const ELECTRON = cheminElectron as unknown as string;
const racine = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
const reglagesDuPoste = (s: Sandbox): string => (EMPAQUETE ? join(s.profile, 'AppData', 'Roaming', 'Project OS') : s.userData);

test('chaque fenêtre ne sert que sa page et les fichiers de l’interface', async () => {
  const s = sandbox();
  const horsInterface = join(s.root, 'fichier-du-poste.txt');
  writeFileSync(horsInterface, 'contenu personnel');
  const { app, page } = await launch(s);
  try {
    await expect(page).toHaveURL('app://project-os/index.html', { timeout: 15_000 });
    expect(await page.evaluate(() => (globalThis as unknown as { origin: string; isSecureContext: boolean }).origin)).toBe('app://project-os');
    const lire = (urls: string[], partition: string | null = null) =>
      app.evaluate(async ({ session }, [adresses, part]) => {
        const ses = part === null ? session.defaultSession : session.fromPartition(part);
        const out: Record<string, string> = {};
        for (const url of adresses) {
          out[url] = await ses.fetch(url).then(
            async (r) => `${r.status} ${(await r.text()).length > 0 ? 'contenu' : 'vide'}`,
            (e: Error) => `refusé ${e.message}`,
          );
        }
        return out;
      }, [urls, partition] as const);
    expect(await lire(['app://project-os/index.html'])).toEqual({ 'app://project-os/index.html': '200 contenu' });
    const refusees = [
      'app://project-os/public.html',
      'app://project-os/../main/main.js',
      'app://project-os/%2e%2e/main/main.js',
      'app://project-os/..%2fmain%2fmain.js',
      'app://project-os/..%5cmain%5cmain.js',
      'app://project-os/assets/%2e%2e/%2e%2e/main/main.js',
      'app://project-os/absent.js',
    ];
    expect(await lire(refusees)).toEqual(Object.fromEntries(refusees.map((u) => [u, '404 vide'])));
    // Demandé à la session elle-même, donc sans la règle de contenu de la page : preuve du filtre seul.
    const fichier = pathToFileURL(horsInterface).href;
    expect((await lire([fichier]))[fichier]).toMatch(/^refusé/);
    // Écran public : sa session ne sert que `public.html`, sans fichier du poste ni page de l'interface ; rouvrable.
    const pont = (method: string, params?: unknown) =>
      page.evaluate(([m, p]) => (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never) as Promise<{ ok: boolean }>, [method, params] as const);
    const etat = { titre: 'Point 1', minuteur: { enMarche: false, secondesDeBase: 0, horodatage: 0 }, noir: false };
    for (let i = 0; i < 2; i++) {
      expect((await pont('publicScreen.open', etat)).ok).toBe(true);
      const publique = () => app.windows().find((w) => !w.isClosed() && w.url() === 'app://project-os/public.html');
      await expect.poll(() => publique() !== undefined).toBe(true);
      await expect(publique()!.locator('#titre')).toHaveText('Point 1');
      const vues = await lire(['app://project-os/public.html', 'app://project-os/index.html', fichier], 'pos-public-screen');
      expect(vues).toMatchObject({ 'app://project-os/public.html': '200 contenu', 'app://project-os/index.html': '404 vide' });
      expect(vues[fichier]).toMatch(/^refusé/);
      expect((await pont('publicScreen.close')).ok).toBe(true);
      await expect.poll(() => publique() === undefined).toBe(true);
    }
    // Cadre posé dans la page : refusé par sa règle de contenu.
    const cadre = await page.evaluate(
      () =>
        new Promise<string>((done) => {
          const d = (globalThis as unknown as { document: { createElement(t: string): { src: string; onload: () => void }; body: { appendChild(e: unknown): void }; addEventListener(t: string, l: (e: { violatedDirective: string }) => void): void } }).document;
          d.addEventListener('securitypolicyviolation', (e) => done(e.violatedDirective));
          const f = d.createElement('iframe');
          f.src = 'app://project-os/index.html';
          d.body.appendChild(f);
          setTimeout(() => done('aucun refus'), 5_000);
        }),
    );
    expect(cadre).toBe('frame-src');
  } finally {
    await app.close();
  }
});

/** Profil laissé par une version d'avant : la page de l'interface ouverte par `file:`, ses valeurs et son zoom. */
async function profilDAvant(userData: string, valeurs: Record<string, string>, zoom: number): Promise<void> {
  mkdirSync(userData, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), 'pos-avant-'));
  const main = join(dir, 'avant.cjs');
  writeFileSync(
    main,
    `const { app, BrowserWindow } = require('electron');
app.setPath('userData', ${JSON.stringify(userData)});
// Comme Project OS (SEC-03) : sans cette adresse locale, ce petit programme demanderait un dictionnaire à Google.
app.on('session-created', (s) => s.setSpellCheckerDictionaryDownloadURL('file:///dictionnaires-absents/'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadFile(${JSON.stringify(resolve('dist/renderer/index.html'))});
  await w.webContents.executeJavaScript(${JSON.stringify(`for (const [k, v] of ${JSON.stringify(Object.entries(valeurs))}) localStorage.setItem(k, v)`)});
  w.webContents.setZoomLevel(${zoom});
  w.webContents.session.flushStorageData();
  globalThis.pret = true;
});`,
  );
  const app = await electron.launch({ executablePath: ELECTRON, args: [...racine, main] });
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { pret?: boolean }).pret === true)).toBe(true);
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}

/** Lance l'application et rend la fenêtre de l'interface (la page sans fenêtre de la reprise vient avant elle). */
async function lancer(s: Sandbox, executable: string | undefined): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    ...(executable ? { executablePath: executable } : {}),
    args: EMPAQUETE ? [] : [...racine, resolve('dist/main/main.js')],
    env: {
      ...(process.env as Record<string, string>),
      PROJECT_OS_USER_DATA: s.userData,
      PROJECT_OS_WORKSPACES_DIR: s.workspaces,
      ...(EMPAQUETE ? { USERPROFILE: s.profile, HOME: s.profile, APPDATA: join(s.profile, 'AppData', 'Roaming'), LOCALAPPDATA: join(s.profile, 'AppData', 'Local') } : moteurLocalAbsentEnv(s)),
    },
  });
  const interfaceOuverte = () => app.windows().find((w) => !w.isClosed() && w.url() === 'app://project-os/index.html');
  await expect.poll(() => interfaceOuverte() !== undefined, { timeout: 30_000 }).toBe(true);
  const page = interfaceOuverte()!;
  await expect(page.locator('#root')).not.toBeEmpty();
  return { app, page };
}

const VALEURS = { 'projectos.ui.theme': 'sombre', 'project-os.meetings.unsaved.notes:essai': '{"value":"Note d’hier « non enregistrée »","at":"2026-12-01T08:00:00.000Z"}' };
const REPERE = 'project-os.reprise-origine';

async function reprise(executable: string | undefined): Promise<void> {
  const s = sandbox();
  const reglages = reglagesDuPoste(s);
  const etat = join(reglages, 'interface-origin.json');
  await profilDAvant(reglages, VALEURS, 1);
  const stockage = (page: Page) => page.evaluate(() => ({ ...(globalThis as unknown as { localStorage: Record<string, string> }).localStorage }));
  const zoom = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomLevel());

  let { app, page } = await lancer(s, executable);
  expect(await stockage(page)).toMatchObject({ ...VALEURS, [REPERE]: expect.stringMatching(/^[0-9a-f]{64}$/) });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // Chromium garde le zoom d'une page `file:` à son adresse entière : reprise vérifiable seulement au même emplacement.
  if (!EMPAQUETE) expect(await zoom(app)).toBe(1);
  expect(existsSync(etat)).toBe(false);
  await app.close();

  ({ app, page } = await lancer(s, executable));
  expect(await stockage(page)).toMatchObject(VALEURS);
  expect(await stockage(page)).not.toHaveProperty([REPERE]);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  if (!EMPAQUETE) expect(await zoom(app)).toBe(1);
  expect(JSON.parse(readFileSync(etat, 'utf8'))).toEqual({ reprise: 'terminee' });
  await page.evaluate(() => (globalThis as unknown as { localStorage: { clear(): void } }).localStorage.clear());
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomLevel(0));
  await app.close();

  // Troisième lancement, fichier de clôture perdu : la reprise est rejouée sur un ancien stockage vide, rien ne revient.
  rmSync(etat);
  ({ app, page } = await lancer(s, executable));
  expect(await stockage(page)).not.toHaveProperty(['projectos.ui.theme']);
  expect(await zoom(app)).toBe(0);
  await app.close();
}

test('profil d’une version d’avant : préférences et copie de secours reprises, puis anciennes valeurs effacées', async () => {
  test.setTimeout(120_000);
  await reprise(EMPAQUETE);
});

test('même reprise avec le fusible des pages « file: » coupé, comme dans l’application installée', async () => {
  test.skip(!!EMPAQUETE, 'Application installée : son fusible est déjà coupé, l’essai précédent en est la preuve.');
  test.setTimeout(180_000);
  const copie = mkdtempSync(join(tmpdir(), 'pos-electron-'));
  try {
    cpSync(dirname(ELECTRON), copie, { recursive: true });
    const executable = join(copie, basename(ELECTRON));
    await flipFuses(executable, { version: FuseVersion.V1, [FuseV1Options.GrantFileProtocolExtraPrivileges]: false });
    await reprise(executable);
  } finally {
    rmSync(copie, { recursive: true, force: true });
  }
});
