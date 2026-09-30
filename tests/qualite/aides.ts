/**
 * Chantier Q — aides des parcours exploratoires. Réutilise le lancement réel de `tests/e2e/app.ts` (aucune seconde
 * implémentation) ; ajoute seulement la création d'un espace, l'appel du pont et les dialogues natifs simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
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
