/**
 * Chantier Q — aides des parcours exploratoires. Réutilise le lancement réel de `tests/e2e/app.ts` (aucune seconde
 * implémentation) ; ajoute seulement la création d'un espace, l'appel du pont et les dialogues natifs simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { ChildProcess } from 'node:child_process';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, type Sandbox } from '../e2e/app';

export { launch, sandbox, type Sandbox };
// D-348 : les rubriques sont rangées dans cinq parties ; l'aide commune des parcours d'écran les ouvre (PERF-N01, D-426).
export { ouvrirProjet, rubrique } from '../e2e/helpers/espaces';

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

/** Code local fictif des comptes d'essai (jamais un secret réel). */
export const CODE_QA = 'code-qa-fictif-D50';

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
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill(user);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

export function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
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
 * `proc` : le processus Electron lancé (numéro, sortie) — pour attendre une fermeture applicative (variante N2 de L7 :
 * `page.close()` laisse l'application quitter d'elle-même et écrire son coffre, ce qu'un `kill` immédiat empêche).
 */
export async function launchAvecCoffre(s: Sandbox): Promise<{ page: Page; proc: ChildProcess; close: () => Promise<void> }> {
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
    proc,
    close: async () => {
      await browser!.close().catch(() => undefined);
      await arreter();
    },
  };
}

/**
 * Attend la fin naturelle d'un processus lancé (après `page.close()`, qui laisse l'application quitter d'elle-même) ;
 * rend `false` au-delà du délai — l'appelant décide alors de l'arrêt (`close()`, qui tue si besoin).
 */
export function attendreFin(proc: ChildProcess, ms = 30_000): Promise<boolean> {
  if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve(true);
  return new Promise((r) => {
    const t = setTimeout(() => r(false), ms);
    proc.once('exit', () => {
      clearTimeout(t);
      r(true);
    });
  });
}
