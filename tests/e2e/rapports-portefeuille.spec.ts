/**
 * D-577 — dans l'application construite, rubrique « Rapports » : un modèle ouvert en un geste, un nombre qui montre ses lignes, un filtre
 * qui change toute la page, un cadre composé et réglé, puis tout retrouvé après la relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { encart, etirerEncart, glisserEncart } from './helpers/encarts';
import { rubrique } from './helpers/espaces';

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

test('modèle, détail d’un nombre, filtre, cadre ajouté ; relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  for (const [name, late] of [['Portail', 2], ['Téléphonie', 1]] as const) {
    const p = await invoke<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
    for (let i = 1; i <= 3; i += 1) await invoke(page, 'items.create', { projectId: p.id, typeKey: 'action', title: `${name} ${i}`, fields: { echeance: i <= late ? '2020-01-06' : '2999-01-06' } });
  }

  await rubrique(page, 'Rapports');
  await page.getByRole('button', { name: /^Santé des projets/ }).click();
  const late = page.getByRole('button', { name: /^Éléments en retard\s: 3/ });
  await late.click();
  const rows = page.getByRole('dialog', { name: 'Éléments en retard' });
  await expect(rows.getByRole('row')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(rows).toBeHidden();

  await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Téléphonie' });
  await expect(page.getByRole('button', { name: /^Éléments en retard\s: 1/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tout afficher' }).click();
  await expect(late).toBeVisible();

  // Composer : un tableau des actions par projet, détaillé par situation.
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await page.getByRole('button', { name: 'Ajouter un encart' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un encart' });
  await dialog.getByLabel('Présentation').selectOption({ label: 'Un tableau' });
  await dialog.getByLabel('Détailler par').selectOption({ label: 'Situation' });
  await expect(dialog.getByRole('columnheader', { name: 'En retard' })).toBeVisible();
  await dialog.getByLabel('Titre').fill('Mes actions');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  // D-700 : le tableau glissé en tête, puis étiré jusqu'à toute la largeur.
  await glisserEncart(page, 'Mes actions', 'Projets', 'avant');
  await etirerEncart(page, 'Mes actions', 900, 0);
  await expect(encart(page, 'Mes actions')).toHaveAttribute('data-size', '12');
  await shot(page, 'd700-rapport-composition');
  await lisibleClairEtSombre(page, 'rapport en composition');
  await page.getByLabel('Nom du rapport').fill('Comité de mars');
  await page.getByLabel('Nom du rapport').press('Enter');
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page.getByRole('region', { name: 'Mes actions' }).getByRole('row', { name: /Portail/ })).toContainText('2');
  // La file d'enregistrement est vide quand la partie locale connaît le nouveau nom.
  await expect.poll(async () => (await invoke<{ name: string; definition: { widgets: unknown[] } }[]>(page, 'portfolio.reports', undefined)).map((r) => [r.name, r.definition.widgets.length])).toEqual([['Comité de mars', 8]]);

  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Rapports');
  await expect(page.locator('.block').first().getByRole('region', { name: 'Mes actions' })).toBeVisible();
  await expect(page.locator('.block').first()).toHaveAttribute('data-size', '12');
  await app.close();
});
