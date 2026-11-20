/**
 * T6c, étape 7 — copier une colonne du Kanban, à la souris réelle (UC-16, UC-37, UC-42). La fenêtre propose « Seulement la colonne » d'abord et
 * « La colonne avec ses cartes » (le moteur de copie d'une carte de T5, carte par carte, jamais une règle de T6) ; la copie se place juste à
 * droite avec sa limite ; l'ordre est retrouvé après relance ; au-delà de la borne de T5 (25 cartes) « avec ses cartes » est inactif avec sa
 * raison ; à 30 colonnes l'entrée n'est plus offerte. Fenêtre d'essai 1280×813 px (813 est la hauteur). Les boutons radio se cliquent puis on
 * attend l'état (leçon 4). Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { api, col, colId, colMenu, header, live, orderOf, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

const titles = (page: Page, columnId: string) => col(page, columnId).locator('.kanban-card .kanban-card-title').allTextContents();
async function openCopy(page: Page, columnId: string) {
  await colMenu(page, columnId).click();
  await page.getByRole('menuitem', { name: 'Copier la colonne…' }).click();
  return page.getByRole('dialog', { name: /^Copier la colonne/ });
}

test('copier seulement la colonne : à droite de l’originale, « Copie de … », limite copiée, focus sur la copie ; l’ordre est retrouvé après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Copier', 3);
  const todo = await colId(page, projectId, 'À faire');
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: todo, limit: 5 });
  let dialog = await openCopy(page, todo);
  await expect(dialog.getByTestId('kanban-copy-name')).toBeFocused();
  await expect(dialog.getByTestId('kanban-copy-name')).toHaveValue('Copie de À faire');
  await expect(dialog.getByRole('radio', { name: 'Seulement la colonne' })).toBeChecked();
  await shot(page, 't6-copier-fenetre');
  // Nom invalide : la fenêtre reste ouverte et dit pourquoi ; rien n'est écrit.
  await dialog.getByTestId('kanban-copy-name').fill('x'.repeat(61));
  await dialog.getByTestId('kanban-copy-submit').click();
  await expect(dialog.getByTestId('kanban-copy-problem')).toHaveText('Le nom d’une colonne tient en 60 signes au plus.');
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);
  // Nom de 60 signes : accepté.
  const sixty = 'é'.repeat(60);
  await dialog.getByTestId('kanban-copy-name').fill(sixty);
  await dialog.getByTestId('kanban-copy-submit').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', sixty, 'En cours', 'Fait']);
  const copyId = await colId(page, projectId, sixty);
  await expect(header(page, copyId)).toBeFocused();
  await expect(live(page)).toContainText('copiée');
  await expect(col(page, copyId).locator('.kanban-card')).toHaveCount(0);
  await expect(header(page, copyId).locator('.count')).toHaveText('0 carte sur 5');
  const board = await api<{ limits?: { columnKey: string; limit: number }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  expect(board.limits).toEqual(expect.arrayContaining([{ columnKey: todo, limit: 5 }, { columnKey: copyId, limit: 5 }]));
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(3);
  await shot(page, 't6-copier-resultat');

  // Relancer l'application : la copie est là, à sa place.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Copier/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', sixty, 'En cours', 'Fait']);
  // Annuler la fenêtre : rien n'est écrit.
  dialog = await openCopy(page, todo);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(colMenu(page, todo)).toBeFocused();
  expect(await orderOf(page, projectId)).toHaveLength(4);
  await app.close();
});

test('copier la colonne avec ses cartes : les cartes sont copiées une par une dans la copie, dans le même ordre ; une carte archivée n’est pas copiée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Copier avec', 4);
  const todo = await colId(page, projectId, 'À faire');
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [items.find((i) => i.title === 'Carte 4')!.id] });
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(3);
  const originals = await titles(page, todo);
  expect(originals).toEqual(['Carte 1', 'Carte 2', 'Carte 3']);
  const dialog = await openCopy(page, todo);
  await dialog.getByRole('radio', { name: 'La colonne avec ses cartes' }).click();
  await expect(dialog.getByRole('radio', { name: 'La colonne avec ses cartes' })).toBeChecked();
  await expect(dialog.getByTestId('kanban-copy-cards-help')).toContainText('une par une');
  await expect(dialog.getByText('Les cartes archivées ne sont pas copiées.')).toBeVisible();
  await dialog.getByTestId('kanban-copy-submit').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'Copie de À faire', 'En cours', 'Fait']);
  const copyId = await colId(page, projectId, 'Copie de À faire');
  await expect(col(page, copyId).locator('.kanban-card')).toHaveCount(3);
  expect(await titles(page, copyId)).toEqual(originals);
  expect(await titles(page, todo)).toEqual(originals);
  await expect(live(page)).toContainText('3 cartes copiées sur 3.');
  // La carte archivée n'a pas été copiée : le projet compte 4 + 3 cartes.
  expect((await api<{ title: string }[]>(page, 'items.list', { projectId })).filter((i) => i.title === 'Carte 4')).toHaveLength(1);
  expect((await api<{ title: string }[]>(page, 'items.list', { projectId })).length).toBe(7);
  await app.close();
});

test('au-delà de la borne de T5 (25 cartes), « avec ses cartes » est inactif avec sa raison ; à 30 colonnes, l’entrée « Copier la colonne… » n’est plus offerte', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Copier borne', 26);
  const todo = await colId(page, projectId, 'À faire');
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(26);
  const dialog = await openCopy(page, todo);
  const withCards = dialog.getByRole('radio', { name: 'La colonne avec ses cartes' });
  await expect(withCards).toBeDisabled();
  await expect(dialog.getByTestId('kanban-copy-why')).toHaveText('Cette colonne a plus de 25 cartes : la copie de cartes en compte 25 au plus.');
  await expect(dialog.getByRole('radio', { name: 'Seulement la colonne' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // 30 colonnes (3 + 27) : plus d'entrée de copie ni d'insertion.
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: Array.from({ length: 10 }, (_, i) => ({ label: `Plus ${i}`, rank: `0000001${i}V` })) });
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: Array.from({ length: 10 }, (_, i) => ({ label: `Encore ${i}`, rank: `0000002${i}V` })) });
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: Array.from({ length: 7 }, (_, i) => ({ label: `Fin ${i}`, rank: `0000003${i}V` })) });
  await expect.poll(async () => (await orderOf(page, projectId)).length).toBe(30);
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Copier la colonne…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Ajouter une colonne à gauche…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await app.close();
});
