/**
 * D-920 à D-923 sur le produit construit (UC-16) : conditions avec « et » / « ou » dans la liste d'un projet, vue enregistrée qui les garde,
 * « Toutes les tâches » en liste : trier, corriger sur place dans deux méthodes différentes, filtrer, garder la vue.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays } from '../../src/core/domain/dates';
import { cocher } from './helpers/cocher';

type Lite = { id: string; ref: string; title: string; state: string | null; fields: Record<string, unknown> };
const CAPTURES = process.env.D920_CAPTURES;
const photo = async (page: Page, nom: string) => {
  if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `${nom}.png`) });
};

test('conditions, vue gardée avec son filtre, et la liste de tous les projets', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  const today = isoToday();
  const make = (project: string, typeKey: string, title: string, fields: Record<string, string> = {}) => api<Lite>(page, 'items.create', { projectId: project, typeKey, title, fields });
  const get = (i: Lite) => api<Lite>(page, 'items.get', { id: i.id });
  const camion = await make(projectId, 'action', 'Réserver le camion', { responsable: 'Camille', echeance: addDays(today, 2) });
  const archives = await make(projectId, 'action', 'Emballer les archives', { responsable: 'Nadia', echeance: addDays(today, 20) });
  await make(projectId, 'action', 'Prévenir les services');
  await ongletProjet(page, 'Actions', { exact: true });
  const lignes = page.locator('.view-list tr[data-item-ref]');
  await expect(lignes).toHaveCount(3);

  // « Titre contient camion » OU « Échéance est vide ».
  await page.getByTestId('kanban-filter-open').click();
  const fenetre = page.getByRole('dialog');
  await fenetre.getByRole('button', { name: 'Ajouter une condition' }).click();
  await fenetre.getByLabel('Condition 1 : information').selectOption({ label: 'Titre' });
  await fenetre.getByLabel('Condition 1 : valeur').fill('camion');
  await fenetre.getByRole('button', { name: 'Ajouter une condition' }).click();
  await fenetre.getByLabel('Condition 2 : information').selectOption('echeance');
  await fenetre.getByLabel('Condition 2 : comparaison').selectOption('empty');
  await photo(page, 'conditions');
  await expect(lignes).toHaveCount(0);
  await fenetre.getByLabel('Garder ce qui remplit').selectOption('any');
  await expect(lignes).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('contient « camion » ou');

  // La vue garde ce filtre ; « Effacer » puis un clic sur la vue le rend.
  await page.getByRole('button', { name: 'Affichage…' }).click();
  await page.getByLabel('Enregistrer cette vue sous le nom').fill('À régler');
  await page.getByRole('button', { name: 'Enregistrer la vue' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const vue = page.getByTestId('list-views').getByRole('button', { name: 'À régler' });
  await expect(vue).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('kanban-filter-clear').click();
  await expect(lignes).toHaveCount(3);
  await expect(vue).toHaveAttribute('aria-pressed', 'false');
  await vue.click();
  await expect(lignes).toHaveCount(2);
  await photo(page, 'vue-gardee');
  await page.getByTestId('kanban-filter-clear').click();

  // Deux méthodes dans une seule liste.
  const idees = (await api<{ id: string }>(page, 'projects.create', { name: 'Idées en vrac', code: 'IDEE', methodKey: 'builtin.board', fields: {} })).id;
  const salon = await make(idees, 'carte', 'Visiter un salon', { echeance: addDays(today, 6) });
  await rubrique(page, 'Toutes les tâches');
  const main = page.locator('main');
  // Par son étiquette : le clic attend que la page, qui vient de s'ouvrir, soit en place.
  await main.locator('label', { has: page.getByRole('radio', { name: 'Liste' }) }).click();
  await expect(main.getByRole('radio', { name: 'Liste' })).toBeChecked();
  const ligne = (i: Lite) => main.locator(`tr[data-item-id="${i.id}"]`);
  const titres = main.locator('tr[data-item-id] .list-title');
  await expect(titres).toHaveCount(4);
  await expect(titres.nth(0)).toContainText('Réserver le camion');
  await expect(titres.nth(1)).toContainText('Visiter un salon');
  await expect(ligne(salon)).toContainText('IDEE');
  await main.getByRole('button', { name: 'Échéance', exact: true }).click();
  await expect(titres.nth(0)).toContainText('Emballer les archives');
  await photo(page, 'toutes-les-taches');

  // Corriger sur place : une date dans un projet, un responsable et un statut dans l'autre ; « Annuler ».
  await ligne(salon).locator('[data-cell$=" echeance"]').click();
  await ligne(salon).locator('input[type="date"]').fill(addDays(today, 9));
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await get(salon)).fields.echeance).toBe(addDays(today, 9));
  await ligne(archives).locator('[data-cell$=" state"]').click();
  await ligne(archives).locator('select').selectOption({ label: 'En cours' });
  await expect.poll(async () => (await get(archives)).state).toBe('en_cours');
  await page.locator('.toast', { hasText: 'En cours' }).getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(async () => (await get(archives)).state).toBe('a_faire');
  await ligne(camion).getByRole('checkbox', { name: /Terminer/ }).click();
  await expect.poll(async () => (await get(camion)).state).toBe('terminee');
  await main.getByLabel('Masquer les terminées').check();
  await expect(titres).toHaveCount(3);
  await expect(main.getByTestId('all-tasks-count')).toHaveText('3 sur 4 tâches');

  // Conditions communes, puis la vue gardée, retrouvée depuis le Kanban.
  await main.getByRole('button', { name: 'Conditions…' }).click();
  await fenetre.getByRole('button', { name: 'Ajouter une condition' }).click();
  await fenetre.getByLabel('Condition 1 : information').selectOption({ label: 'Titre' });
  await fenetre.getByLabel('Condition 1 : valeur').fill('salon');
  await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(titres).toHaveCount(1);
  await expect(main.getByTestId('all-tasks-rules')).toHaveText('Titre contient « salon »');
  await main.getByRole('button', { name: 'Affichage…' }).click();
  await fenetre.getByLabel('Regrouper par').selectOption({ label: 'Projet' });
  await fenetre.getByLabel('Enregistrer cette vue sous le nom').fill('Salons');
  await fenetre.getByRole('button', { name: 'Enregistrer la vue' }).click();
  await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await cocher(main.getByRole('radio', { name: 'Kanban' }));
  await expect(main.locator('.kanban-card')).toHaveCount(1);
  await main.getByRole('button', { name: 'Tout montrer' }).click();
  await expect(main.locator('.kanban-card')).toHaveCount(4);
  await main.locator('label', { has: page.getByRole('radio', { name: 'Liste' }) }).click();
  await expect(main.getByRole('radio', { name: 'Liste' })).toBeChecked();
  await main.getByTestId('list-views').getByRole('button', { name: 'Salons' }).click();
  await expect(titres).toHaveCount(1);
  await expect(main.locator('.list-group-name')).toContainText('IDEE');
  await photo(page, 'vue-commune');

  // La fiche s'ouvre dans son projet et se referme sur la même liste.
  await ligne(salon).getByRole('button', { name: 'Visiter un salon' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Visiter un salon/ }).first()).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(ligne(salon).getByRole('button', { name: 'Visiter un salon' })).toBeFocused();
  await app.close();
});
