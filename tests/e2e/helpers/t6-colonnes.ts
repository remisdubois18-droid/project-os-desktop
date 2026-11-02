/**
 * Aides d'essai de T6a : monter un tableau libre à trois colonnes, et glisser une colonne par son en-tête à la souris réelle
 * (glisser natif de Chromium). `helpers/kanban.ts` ne glisse que des cartes. Le test garde la charge de vérifier le résultat.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { launch, type Sandbox } from '../app';
import { applyHostedDisplay } from './kanban';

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

export interface Col {
  id: string;
  label: string;
  rank: string;
}
export const boardOf = (page: Page, projectId: string) => api<{ columns: Col[]; placements: { itemId: string; columnId: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
/** Noms des colonnes dans l'ordre du tableau lu (rang puis identifiant). */
export async function orderOf(page: Page, projectId: string): Promise<string[]> {
  const b = await boardOf(page, projectId);
  return [...b.columns].sort((x, y) => (x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : x.id < y.id ? -1 : 1)).map((c) => c.label);
}
export const colId = async (page: Page, projectId: string, label: string) => (await boardOf(page, projectId)).columns.find((c) => c.label === label)!.id;

export const col = (page: Page, columnId: string): Locator => page.locator(`.kanban-col[data-column-id="${columnId}"]`);
export const header = (page: Page, columnId: string): Locator => col(page, columnId).locator('.kanban-col-header');
export const colMenu = (page: Page, columnId: string): Locator => col(page, columnId).getByTestId('kanban-col-menu');
export const live = (page: Page): Locator => page.getByTestId('kanban-live');
/** Noms affichés des colonnes, de gauche à droite (colonnes dépliées : titre ; repliées : le nom de la bande). */
export const shownOrder = (page: Page) =>
  page.locator('.kanban-col').evaluateAll((els) => els.map((e) => (e.querySelector('.kanban-col-header > span:first-child') ?? e.querySelector('.kanban-fold-label'))?.textContent?.trim() ?? ''));

/** Espace + projet « Tableau libre » avec `count` cartes « Carte n » ; les trois colonnes de départ sont créées. */
export async function setupFree(s: Sandbox, projectName: string, count: number, withColumns = true, method: RegExp = /Tableau libre/, typeKey = 'carte') {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Colonnes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Colonnes'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}` });
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  if (count > 0) await expect(page.locator('.kanban-card')).toHaveCount(count);
  if (withColumns) {
    await page.getByTestId('kanban-start-columns').click();
    await expect(page.locator('.kanban-col')).toHaveCount(3);
  }
  return { app, page, projectId };
}

/** Types du navigateur décrits ici : les essais sont compilés sans la bibliothèque DOM. */
type Box = { x: number; y: number; width: number; height: number };

/**
 * Glisse la colonne `fromId` par son en-tête et la lâche sur le côté `side` de la colonne `toId` (moitié gauche ou droite). Les deux points
 * sont calculés avant d'appuyer ; la souris parcourt le trajet en plusieurs pas. La prise est le bord gauche de l'en-tête (jamais « Menu »).
 */
export async function dragColumn(page: Page, fromId: string, toId: string, side: 'left' | 'right', onHold?: () => Promise<void>): Promise<void> {
  const grip = (await (col(page, fromId).locator('.kanban-col-header, [data-testid="kanban-fold-open"]').first().boundingBox())) as Box;
  const target = (await col(page, toId).boundingBox()) as Box;
  const from = { x: grip.x + 10, y: grip.y + grip.height / 2 };
  const to = { x: side === 'left' ? target.x + 12 : target.x + target.width - 12, y: target.y + 40 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y + 4, { steps: 3 });
  await page.mouse.move((from.x + to.x) / 2, to.y, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  if (onHold) await onHold();
  await page.mouse.up();
}
