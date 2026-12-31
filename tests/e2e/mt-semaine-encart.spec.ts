/**
 * MT-SEMAINE (UC-15) sur le produit assemblé : la liste « À faire aujourd’hui » de « Mon travail » (D-454) montre, après les retards, les éléments non
 * terminés dont l'échéance tombe entre aujourd'hui et les six jours suivants, sans reprendre un élément déjà « En retard »,
 * et ouvre la fiche au clic. « Tous mes projets » montre aussi les éléments des autres ; « Ce qui me concerne » ne garde que les miens.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('« À faire cette semaine » : compté, borné à la semaine, sans doublon avec « En retard », ouvre la fiche', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Semaine');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Semaine'));
  await page.getByLabel('Votre nom').fill('Léa Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier semaine', methodKey: 'builtin.simple' });
  const mk = (title: string, responsable: string, echeance: string | null) =>
    api<{ id: string; rev: number }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields: { responsable, ...(echeance ? { echeance } : {}) } });
  await mk('Échéance aujourd’hui', 'Léa Martin', today);
  await mk('Échéance dans six jours', 'Léa Martin', addDays(today, 6));
  await mk('Échéance dans sept jours', 'Léa Martin', addDays(today, 7));
  await mk('Déjà en retard', 'Léa Martin', addDays(today, -1));
  await mk('Pour Carla cette semaine', 'Carla', addDays(today, 3));
  const fait = await mk('Terminée cette semaine', 'Léa Martin', addDays(today, 2));
  await api(page, 'items.transition', { id: fait.id, rev: fait.rev, to: 'terminee' });

  await rubrique(page, 'Aide');
  await rubrique(page, 'Mon travail');

  // ERG-15 : « À faire aujourd’hui » ne liste que les retards et le jour ; la semaine suit, sous « Plus tard cette semaine » ; la partie « À venir (30 jours) »
  // (D-422) reste repliée en dessous.
  const week = page.locator('[data-cockpit="my-work-today"]');
  const weekList = week.locator('.my-work-today-list');
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(week).toContainText('Échéance aujourd’hui');
  await expect(weekList).not.toContainText('Échéance dans six jours');
  const laterList = week.locator('.my-work-later-list');
  await expect(week.getByRole('heading', { name: 'Plus tard cette semaine' })).toBeVisible();
  await expect(laterList).toContainText('Échéance dans six jours');
  await expect(laterList).toContainText('Pour Carla cette semaine');
  await expect(laterList).not.toContainText('Échéance aujourd’hui');
  await expect(weekList).not.toContainText('Échéance dans sept jours');
  await expect(week.getByTestId('my-work-upcoming')).toContainText('Échéance dans sept jours');
  // L'élément en retard n'est pas repris dans la semaine : il suit ceux du jour, marqué « En retard » (D-1505).
  await expect(week.locator('li[data-today="week"]', { hasText: 'Déjà en retard' })).toHaveCount(0);
  await expect(week.locator('li[data-today="overdue"]', { hasText: 'Déjà en retard' })).toContainText('En retard ·');
  await expect(weekList.locator('li[data-item-ref]').first()).toContainText('Échéance aujourd’hui');
  await expect(weekList.locator('li[data-item-ref]').last()).toContainText('Déjà en retard');

  // « Ce qui me concerne » : seulement les éléments désignés au nom du profil.
  await page.getByRole('button', { name: 'Ce qui me concerne' }).click();
  await expect(week).toContainText('Échéance aujourd’hui');
  await expect(week.locator('[data-today]', { hasText: 'Pour Carla cette semaine' })).toHaveCount(0);

  // Ouverture de la fiche au clic.
  await week.locator('.link-button', { hasText: /Échéance dans six jours/ }).click();
  await expect(page.getByRole('dialog', { name: /Échéance dans six jours/ })).toBeVisible();
  await app.close();
});
