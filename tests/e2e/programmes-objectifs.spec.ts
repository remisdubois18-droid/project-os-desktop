/**
 * D-578 — dans l'application construite : un programme créé puis complété, un projet rattaché, un objectif mesuré, l'enveloppe dépassée dite,
 * puis tout retrouvé après la relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

test('programme, projet rattaché, objectif mesuré, enveloppe ; relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  const p = await invoke<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  await invoke(page, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500 } });

  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.getByRole('button', { name: 'Nouveau programme' }).click();
  const create = page.getByRole('dialog', { name: 'Nouveau programme' });
  await create.getByLabel('Nom du programme').fill('Relation clients');
  await create.getByLabel('Enveloppe').fill('1000');
  await create.getByRole('button', { name: 'Créer le programme' }).click();

  const sheet = page.locator('.program-sheet');
  await expect(sheet.getByRole('heading', { name: 'Relation clients' })).toBeVisible();
  await sheet.getByLabel('Projet à rattacher').selectOption({ label: 'Portail' });
  await sheet.getByRole('button', { name: 'Rattacher', exact: true }).click();
  await expect(sheet.locator('[data-projet="Portail"]')).toBeVisible();
  await expect(sheet.locator('.program-figures')).toContainText('Enveloppe dépassée de 500,00');

  await sheet.getByRole('button', { name: 'Nouvel objectif' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvel objectif' });
  await form.getByLabel('Objectif', { exact: false }).first().fill('Dossiers en ligne');
  await form.getByLabel('Valeur à atteindre').fill('80');
  await form.getByLabel('Unité', { exact: true }).fill('%');
  await form.getByLabel('Portail').check();
  await form.getByRole('button', { name: 'Créer l’objectif' }).click();
  await expect(form).toBeHidden();
  const line = sheet.locator('[data-objectif="Dossiers en ligne"]');
  await expect(line).toContainText('Pas encore mesuré');
  await line.getByRole('button', { name: 'Dossiers en ligne' }).click();
  const goal = page.getByRole('dialog', { name: 'Dossiers en ligne' });
  await goal.getByLabel('Mesure (%)').fill('82,5');
  await goal.getByRole('button', { name: 'Noter la mesure' }).click();
  await expect(goal.getByRole('row', { name: /82,5\s%/ })).toBeVisible();
  await expect(goal.locator('.goal-tag')).toHaveText('Atteint');
  await goal.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(line).toContainText('82,5 % sur 80 %');

  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await expect(page.locator('.program-card[data-programme="Relation clients"]')).toContainText('1 objectif atteint sur 1');
  await expect(page.locator('[data-objectif="Dossiers en ligne"]')).toContainText('Relation clients');
  await app.close();
});
