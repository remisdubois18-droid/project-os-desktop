/**
 * T6b, étape 5 — trier une colonne du Kanban, à la souris réelle (UC-16, UC-37, UC-42). Le tri **range vraiment** les cartes (l'ordre est
 * retrouvé après relance), un message « Colonne triée · Annuler » le suit, une carte glissée à la main après le tri garde sa place, le filtre
 * est ignoré (toutes les cartes sont triées), un changement de projet remet à zéro la fenêtre et le message. Fenêtre d'essai 1280×813 px
 * (813 est la hauteur). Les boutons radio se cliquent puis on attend l'état (leçon 4). Aucun essai ne dépend du jour : dates fixes.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { dragCardToPosition } from './helpers/kanban';
import { api, col, colId, colMenu, live, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

/** Titres des cartes affichées d'une colonne, de haut en bas. */
const titles = (page: Page, columnId: string) => col(page, columnId).locator('.kanban-card .kanban-card-title').allTextContents();
const bar = (page: Page) => page.getByTestId('kanban-sort-bar');

async function addCards(page: Page, projectId: string) {
  for (const [title, echeance] of [['Mouton', '2026-05-01'], ['Abeille', '2026-03-01'], ['Éléphant', '2026-04-01']] as const) {
    await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { echeance } });
  }
}
async function openSort(page: Page, columnId: string) {
  await colMenu(page, columnId).click();
  await page.getByRole('menuitem', { name: 'Trier…' }).click();
  return page.getByRole('dialog', { name: /^Trier la colonne/ });
}

test('trier par échéance, par titre, par création ; annuler ; relancer retrouve l’ordre ; une carte glissée après le tri garde sa place', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Trier', 2);
  const todo = await colId(page, projectId, 'À faire');
  await addCards(page, projectId);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(5);
  const start = await titles(page, todo);
  expect(start).toEqual(['Carte 1', 'Carte 2', 'Mouton', 'Abeille', 'Éléphant']);

  // Échéance : la plus proche d'abord, sans échéance à la fin. Le focus initial est le premier choix.
  let dialog = await openSort(page, todo);
  await expect(dialog.getByRole('radio', { name: 'Par titre' })).toBeFocused();
  await expect(dialog.getByText('Le filtre est ignoré')).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Par échéance' }).click();
  await expect(dialog.getByRole('radio', { name: 'Par échéance' })).toBeChecked();
  await shot(page, 't6-trier-fenetre');
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Éléphant', 'Mouton', 'Carte 1', 'Carte 2']);
  await expect(live(page)).toContainText('Colonne « À faire » triée par échéance.');
  await expect(bar(page)).toContainText('Colonne « À faire » triée par échéance. Annuler');
  await expect(colMenu(page, todo)).toBeFocused();
  await shot(page, 't6-trier-message');

  // Annuler : l'ordre d'avant, message d'annonce ; le message du tri a disparu.
  await bar(page).getByTestId('kanban-sort-undo').click();
  await expect.poll(() => titles(page, todo)).toEqual(start);
  await expect(live(page)).toContainText('Ordre d’avant rétabli dans la colonne « À faire ».');
  await expect(bar(page)).toHaveCount(0);

  // Titre, puis création dans les deux sens.
  dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par titre' }).click();
  await expect(dialog.getByRole('radio', { name: 'Par titre' })).toBeChecked();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Carte 1', 'Carte 2', 'Éléphant', 'Mouton']);
  dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par date de création, la plus récente d’abord' }).click();
  await expect(dialog.getByRole('radio', { name: 'Par date de création, la plus récente d’abord' })).toBeChecked();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect.poll(() => titles(page, todo)).toEqual(['Éléphant', 'Abeille', 'Mouton', 'Carte 2', 'Carte 1']);
  dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par date de création, la plus ancienne d’abord' }).click();
  await expect(dialog.getByRole('radio', { name: 'Par date de création, la plus ancienne d’abord' })).toBeChecked();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect.poll(() => titles(page, todo)).toEqual(['Carte 1', 'Carte 2', 'Mouton', 'Abeille', 'Éléphant']);

  // Déjà dans cet ordre : une phrase le dit, rien n'est écrit.
  const events = async () => (await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 500 })).filter((e) => e.action === 'board.columnSorted').length;
  const before = await events();
  dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par date de création, la plus ancienne d’abord' }).click();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect(live(page)).toHaveText('Les cartes de cette colonne sont déjà dans cet ordre.');
  expect(await events()).toBe(before);

  // Trié par titre, puis une carte glissée à la main après le tri garde sa place.
  dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par titre' }).click();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Carte 1', 'Carte 2', 'Éléphant', 'Mouton']);
  const refOf = async (title: string) => (await api<{ ref: string; title: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!.ref;
  await dragCardToPosition(page, await refOf('Mouton'), { id: todo, before: await refOf('Carte 1') });
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Mouton', 'Carte 1', 'Carte 2', 'Éléphant']);

  // L'ordre est celui du disque : relancer l'application le retrouve.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Trier/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Mouton', 'Carte 1', 'Carte 2', 'Éléphant']);
  await expect(bar(page)).toHaveCount(0);
  await app.close();
});

test('filtre actif : la phrase est dite et toutes les cartes de la colonne sont triées (vérifié en retirant le filtre) ; le message tient 10 secondes ; une colonne d’une seule carte n’a pas de tri', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Trier filtre', 2);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  await addCards(page, projectId);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(5);
  // Une colonne d'une seule carte : pas d'entrée « Trier… » (rien à ranger).
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  await api(page, 'board.placeCard', { itemId: items.find((i) => i.title === 'Carte 2')!.id, viewKey: 'kanban', columnId: doing });
  await expect(col(page, doing).locator('.kanban-card')).toHaveCount(1);
  await colMenu(page, doing).click();
  await expect(page.getByRole('menuitem', { name: 'Trier…' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Filtre sur « Mouton » : la colonne n'affiche plus que lui.
  await page.getByTestId('kanban-filter-open').click();
  const filter = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await filter.locator('#kanban-filter-text').fill('Mouton');
  await filter.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(1);
  const dialog = await openSort(page, todo);
  await expect(dialog.getByTestId('kanban-sort-filter-note')).toHaveText('Le filtre est ignoré : toutes les cartes de la colonne sont triées.');
  await dialog.getByRole('radio', { name: 'Par titre' }).click();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect(bar(page)).toBeVisible();
  // Le message tient au moins 10 secondes.
  await page.waitForTimeout(10_500);
  await expect(bar(page)).toBeVisible();
  // Retirer le filtre : les cartes cachées ont bien été triées.
  await page.getByTestId('kanban-filter-open').click();
  const again = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await again.locator('#kanban-filter-text').fill('');
  await again.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => titles(page, todo)).toEqual(['Abeille', 'Carte 1', 'Éléphant', 'Mouton']);
  await app.close();
});

test('leçon 6 : changer de projet remet à zéro la fenêtre « Trier » et le message « Annuler »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Trier un', 2);
  const todo = await colId(page, projectId, 'À faire');
  await addCards(page, projectId);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(5);
  let dialog = await openSort(page, todo);
  await dialog.getByRole('radio', { name: 'Par titre' }).click();
  await dialog.getByTestId('kanban-sort-submit').click();
  await expect(bar(page)).toBeVisible();
  // Un autre projet, puis retour : plus de message. Une fenêtre ouverte ne survit pas non plus.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Trier deux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /^Trier la colonne/ })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Trier un/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(bar(page)).toHaveCount(0);
  dialog = await openSort(page, todo);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(colMenu(page, todo)).toBeFocused();
  await app.close();
});
