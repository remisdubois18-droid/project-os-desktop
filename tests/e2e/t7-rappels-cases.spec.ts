/**
 * T7, étape 11 bis (D-112, D-127) — rappels des cases, application assemblée. Une case non cochée dont l'échéance est passée donne
 * une ligne « N cases en retard » dans « Cartes du tableau » du centre « Rappels » ; le premier nombre du bouton (rappels du projet)
 * ne change pas ; la carte « Terminé » ou archivée n'y figure plus. Échéance de case fixe (an 2000 : toujours passée, jamais « aujourd'hui »).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const button = (page: Page) => page.getByTestId('reminders-button');
const section = (page: Page) => page.getByTestId('board-cards-section');

test('une case en retard apparaît dans « Cartes du tableau », sans toucher le premier nombre ; la carte terminée disparaît', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Cases');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Cases'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Tableau des cases');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Tableau des cases')!.id;
  const card = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte avec cases', fields: {} });
  const other = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte sans retard', fields: {} });
  for (const [itemId, text, dueOn] of [[card.id, 'Première case', '2000-01-01'], [card.id, 'Deuxième case', '2000-02-01'], [card.id, 'Case future', '2999-01-01'], [other.id, 'Case lointaine', '2999-01-01']] as const) {
    const list = await api<{ entries: { id: string; text: string }[] }>(page, 'checklist.add', { itemId, text });
    const id = list.entries.find((e) => e.text === text)!.id;
    await api(page, 'checklist.setDetails', { id, assignee: null, dueOn });
  }

  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 1', { timeout: 20_000 });
  await expect(button(page).locator('.reminders-count')).toHaveText('0');
  await button(page).click();
  await expect(section(page).getByRole('heading', { name: 'Cartes du tableau (1)' })).toBeVisible();
  const cases = section(page).locator('[data-board-group="cases"]');
  await expect(cases).toContainText('Carte avec cases');
  await expect(cases).toContainText('2 cases en retard');
  await expect(cases).not.toContainText('Première case'); // jamais le texte d'une case
  await expect(section(page)).not.toContainText('Carte sans retard');

  // Terminée : la ligne disparaît.
  await page.keyboard.press('Escape');
  await api(page, 'board.setDone', { itemId: card.id, done: true });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun', { timeout: 20_000 });
  await app.close();
});
