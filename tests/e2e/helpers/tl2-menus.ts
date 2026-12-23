/** Aides d'essai de TL2 : monter un espace et un projet à tableau, ouvrir un menu du tableau ou de la colonne, choisir une entrée. */
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
import { kanbanSansStatut, launch, type Sandbox } from '../app';
import { applyHostedDisplay } from './kanban';
import { ongletProjet } from './onglets-projet';
import { nouveauProjet } from './espaces';

export async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

/** Types du navigateur décrits ici : les essais sont compilés sans la bibliothèque DOM. */
export type Dom = { document: { activeElement: { textContent: string | null; outerHTML: string; id?: string; getAttribute(n: string): string | null } | null; body: unknown }; innerWidth: number; innerHeight: number };
export const activeText = (page: Page) => page.evaluate(() => ((globalThis as unknown as Dom).document.activeElement?.textContent ?? '').trim());
export const activeAttr = (page: Page, name: string) => page.evaluate((n) => (globalThis as unknown as Dom).document.activeElement?.getAttribute(n) ?? null, name);

/** Espace + projet de la « Méthode simple » avec `count` cartes (« Carte n »), tableau Kanban affiché. */
export async function setupBoard(s: Sandbox, projectName: string, count = 0): Promise<{ app: ElectronApplication; page: Page; projectId: string }> {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  const size = await page.evaluate(() => `${(globalThis as unknown as Dom).innerWidth}x${(globalThis as unknown as Dom).innerHeight}`);
  console.log(`[e2e] fenêtre ${size} px (POS_E2E_WINDOW=${process.env.POS_E2E_WINDOW ?? 'non fixée'})`);
  await page.getByLabel('Nom de l’Espace de travail').fill('Menus');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Menus'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  await kanbanSansStatut(page, projectId); // ces essais portent sur les menus du rangement libre (K-LIBRE)
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  if (count > 0) await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

export const column = (page: Page, name: string): Locator => page.locator(`.kanban-col[aria-label="Colonne ${name}"]`);
export const headers = (page: Page) => page.locator('.kanban-col .kanban-col-header > span:first-child').allTextContents();
export const refsIn = (page: Page, name: string) => column(page, name).locator('.kanban-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-item-ref')));

/** Bouton « Menu » d'une colonne (nom accessible « Menu de la colonne « X » »). */
export const columnMenuButton = (page: Page, name: string): Locator => column(page, name).getByRole('button', { name: `Menu de la colonne « ${name} »` });
export const boardMenuButton = (page: Page): Locator => page.getByRole('button', { name: 'Menu du tableau' });

/** Ouvre le menu de la colonne et choisit l'entrée de ce nom, à la souris. */
export async function chooseColumnEntry(page: Page, name: string, entry: string): Promise<void> {
  await columnMenuButton(page, name).click();
  await page.getByRole('menuitem', { name: entry }).click();
}
export async function chooseBoardEntry(page: Page, entry: string): Promise<void> {
  await boardMenuButton(page).click();
  await page.getByRole('menuitem', { name: entry, exact: true }).click();
}

/** « Colonnes… » du menu du tableau (la fenêtre « Colonnes du tableau »). */
export const openColumnsPanel = (page: Page): Promise<void> => chooseBoardEntry(page, 'Colonnes…');
/** « Limite de cartes… » du menu d'une colonne, désignée par son nom. */
export const openLimitDialog = (page: Page, columnName: string): Promise<void> => chooseColumnEntry(page, columnName, 'Limite de cartes…');
/** Entrées proposées par le menu du tableau (ouvert puis refermé par Échap, le focus revient au bouton). */
export async function boardMenuEntries(page: Page): Promise<string[]> {
  await boardMenuButton(page).click();
  const entries = await page.getByRole('menu').getByRole('menuitem').allTextContents();
  await page.keyboard.press('Escape');
  return entries;
}
