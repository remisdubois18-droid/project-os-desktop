/**
 * Chantier Q — aides des parcours exploratoires. Réutilise le lancement réel de `tests/e2e/app.ts` (aucune seconde
 * implémentation) ; ajoute seulement la création d'un espace, l'appel du pont et les dialogues natifs simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { spawn, type ChildProcess } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, type Sandbox } from '../e2e/app';

export { launch, sandbox, type Sandbox };

/** Appel du pont de l'interface ; lève l'erreur du service. */
export async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Appel du pont qui rend le résultat brut (réussite ou refus), pour prouver un refus. */
export async function apiRaw(page: Page, method: string, params: unknown): Promise<{ ok: boolean; code?: string; message?: string; data?: unknown }> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true, data: r.data } : { ok: false, code: r.error.code, message: r.error.message };
    },
    [method, params] as const,
  );
}

export async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Crée un espace individuel depuis l'écran d'accueil. */
export async function createWorkspace(page: Page, s: Sandbox, name: string, user = 'Camille Qualité'): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill(user);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

export function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Navigation de l’espace' });
}

/**
 * Attend, après un redémarrage sur un espace déjà ouvert, que l'interface affiche l'espace rouvert (navigation de
 * l'espace, rendue seulement quand `workspace.current` est ouvert) avant tout appel à l'API (RW-Q-2 : sous Windows,
 * appel trop tôt, `WORKSPACE_NOT_OPEN`). Signal de l'interface, jamais un délai fixe.
 */
export async function espaceRouvert(page: Page): Promise<void> {
  await expect(nav(page)).toBeVisible({ timeout: 30_000 });
}

/**
 * Marque un test qui prouve une anomalie (`test.fail()`). `QA_PREUVE=1` le lance sans cette marque, pour lire l'échec
 * réel (preuve rejouable) : `QA_PREUVE=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts -g QA-01`.
 */
export function anomalie(id: string, resume: string): void {
  if (process.env.QA_PREUVE) return;
  test.fail(true, `${id} : ${resume}`);
}

export async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

/**
 * Arrêt d'un processus lancé par Q, par son numéro : SIGTERM, puis SIGKILL de secours après 10 s (MC38-Q-4), et attente
 * de sa fin (MC55-Q-5 : sous Windows, un processus encore vivant peut tenir ses fichiers quand le dossier est retiré).
 */
export async function arreterProcessus(proc: ChildProcess): Promise<void> {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  const fin = new Promise((r) => proc.once('exit', r));
  proc.kill();
  const secours = setTimeout(() => proc.kill('SIGKILL'), 10_000);
  await fin;
  clearTimeout(secours);
}

/**
 * Lance l'application **sans le chargeur Electron de Playwright**, qui impose `--password-store=basic`
 * (`playwright-core/lib/server/electron/loader.js`) et rend le coffre du poste indisponible sous Linux quel que soit le
 * trousseau. Même binaire, mêmes variables que `tests/e2e/app.ts` (`launch`), connexion à l'interface par CDP.
 * Pas d'accès au processus principal (dialogues natifs non simulables) : réservé aux parcours qui n'en ont pas besoin.
 */
export async function launchAvecCoffre(s: Sandbox): Promise<{ page: Page; close: () => Promise<void> }> {
  const { spawn } = await import('node:child_process');
  const { chromium } = await import('@playwright/test');
  const electronPath = (await import('electron')).default as unknown as string;
  const proc = spawn(electronPath, ['--no-sandbox', '--remote-debugging-port=0', resolve('dist/main/main.js')], {
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const arreter = () => arreterProcessus(proc);
  // Démarrage manqué (délai, arrêt, échec de `connectOverCDP` ou de la page) : Electron est arrêté et attendu avant de
  // propager l'erreur (MC36-P-5), sinon le processus lancé ici survivrait au test.
  let browser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | undefined;
  let page: Page;
  try {
    const ws = await new Promise<string>((res, rej) => {
      let err = '';
      const t = setTimeout(() => rej(new Error(`application non démarrée : ${err}`)), 30_000);
      proc.stderr!.on('data', (b: Buffer) => {
        err += b.toString();
        const m = /DevTools listening on (ws:\/\/\S+)/.exec(err);
        if (m) {
          clearTimeout(t);
          res(m[1]!);
        }
      });
      proc.on('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`application arrêtée (${code}) : ${err}`));
      });
    });
    browser = await chromium.connectOverCDP(ws);
    const context = browser.contexts()[0]!;
    page = context.pages().find((p) => !p.url().startsWith('devtools')) ?? (await context.waitForEvent('page'));
    page.on('pageerror', (e) => console.error('[renderer error]', e));
    await page.waitForLoadState('domcontentloaded');
  } catch (e) {
    await browser?.close().catch(() => undefined);
    await arreter();
    throw e;
  }
  return {
    page,
    close: async () => {
      await browser!.close().catch(() => undefined);
      await arreter();
    },
  };
}

/** Jeton d'amorçage jetable du point de synchronisation des parcours de Q (aucun secret réel). */
export const BOOT = 'jeton-amorcage-qualite-0123456789-abcdef-jetable';

/**
 * Point de synchronisation réel : construit par esbuild depuis `src/backend/sync-server/main.ts` (sources jamais
 * modifiées), lancé en processus séparé sur la boucle locale, dossier `dir`, état initial = archive de sauvegarde.
 */
export async function startPoint(dir: string, archive: string): Promise<{ proc: ChildProcess; url: string; log: string[]; stop: () => Promise<void> }> {
  const entry = join(dir, 'point.cjs');
  await build({
    entryPoints: [resolve('src/backend/sync-server/main.ts')],
    outfile: entry,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    logLevel: 'error',
  });
  const log: string[] = [];
  const proc = spawn(process.execPath, [entry], {
    env: { ...process.env, POS_SYNC_TOKEN: BOOT, POS_SYNC_HOST: '127.0.0.1', POS_SYNC_PORT: '0', POS_SYNC_DATA: join(dir, 'donnees'), POS_SYNC_ARCHIVE: archive },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Point non démarré (délai de 30 s, arrêt) : le processus lancé ici est arrêté et attendu avant de propager l'erreur
  // (MC56-Q-1), sinon il survivrait au test (l'appelant n'en reçoit jamais le numéro).
  let port: number;
  try {
    port = await new Promise<number>((res, rej) => {
      const t = setTimeout(() => rej(new Error(`point non démarré : ${log.join('')}`)), 30_000);
      proc.stdout!.on('data', (b: Buffer) => {
        log.push(b.toString());
        const m = /LISTENING (\d+)/.exec(log.join(''));
        if (m) {
          clearTimeout(t);
          res(Number(m[1]));
        }
      });
      proc.stderr!.on('data', (b: Buffer) => log.push(b.toString()));
      proc.on('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`point arrêté (${code}) : ${log.join('')}`));
      });
    });
  } catch (e) {
    await arreterProcessus(proc);
    throw e;
  }
  return { proc, url: `http://127.0.0.1:${port}`, log, stop: () => arreterProcessus(proc) };
}


export interface EquipeDeuxPostes {
  pa: Page;
  pb: Page;
  project: { id: string };
  camille: { id: string };
  lou: { id: string };
  obs: { id: string };
}

/**
 * Espace d'équipe à deux postes et un point réel : A (Camille, administrateur) crée l'espace, le projet « Alpha »
 * (méthode simple, ou `methode` importée), les comptes Lou (« Responsable de projet » sur Alpha) et Obs
 * (« Observateur » sur Alpha), s'inscrit ; B rejoint par `sync.join` sous Lou (dossier neuf, jamais une copie). Ignore
 * le test si le coffre du poste est indisponible (sans trousseau). Ferme tout à la fin, réussite ou échec.
 */
export async function equipeDeuxPostes(
  opts: { methode?: { key: string; version: string; definition: unknown } },
  corps: (e: EquipeDeuxPostes) => Promise<void>,
): Promise<void> {
  const sA = sandbox();
  const sB = sandbox();
  const pointDir = join(sA.root, '..', `${basename(sA.root)}-point`);
  const { mkdirSync } = await import('node:fs');
  mkdirSync(pointDir, { recursive: true });
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  const A = await launchAvecCoffre(sA);
  // Second démarrage manqué : le premier poste est fermé avant de propager l'erreur (MC36-P-5).
  const B = await launchAvecCoffre(sB).catch(async (e: unknown) => {
    await A.close();
    throw e;
  });
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe Q', 'Camille');
    if (opts.methode) await api(pa, 'methods.importDefinition', { definition: opts.methode.definition });
    const project = await api<{ id: string }>(pa, 'projects.create', opts.methode ? { name: 'Alpha', methodKey: opts.methode.key, methodVersion: opts.methode.version } : { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const obs = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Obs' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
    const ro = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: project.id } });
    await api(pa, 'access.assign', { accountId: obs.id, roleId: ro.id, scope: { kind: 'project', projectId: project.id } });
    const archive = join(pointDir, 'etat-initial.zip');
    await api(pa, 'backup.create', { destination: archive });
    point = await startPoint(pointDir, archive);
    await api(pa, 'sync.configure', { url: point.url, profile: 'poste' });
    const tokA = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    const stored = await apiRaw(pa, 'sync.setToken', { token: tokA.token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    await api(pa, 'sync.register', undefined);
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
    await api(pb, 'sync.join', { url: point.url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe Q') });
    await api(pb, 'access.selectAccount', { accountId: lou.id });
    await pb.reload();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe Q');
    await corps({ pa, pb, project, camille, lou, obs });
  } finally {
    await A.close();
    await B.close();
    await point?.stop();
  }
}
