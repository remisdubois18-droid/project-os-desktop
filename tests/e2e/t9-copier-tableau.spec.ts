/**
 * T9b — copier un tableau libre, à la souris réelle puis au clavier seul (UC-04, UC-05, UC-37, UC-42). La fenêtre propose « Seulement la structure » d'abord
 * et « Le tableau avec ses cartes » ; la copie est un projet neuf (« Copie de … », sans code) ; le tableau d'origine reste identique ; un arrêt laisse un
 * projet partiel dit en toutes lettres ; la copie se retrouve après relance ; le focus revient à « Menu du tableau ». Fenêtre d'essai 1280×813 px (813 est
 * la hauteur) ; colonnes de 154 px : aucune carte ni aucun en-tête de colonne ne change de taille. Les boutons radio se cliquent puis on attend l'état (leçon 4).
 * Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { api, col, colId, header, setupFree } from './helpers/t6-colonnes';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const menu = (page: Page) => page.getByTestId('kanban-board-menu');
async function openCopy(page: Page) {
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Copier le tableau…' }).click();
  return page.getByRole('dialog', { name: 'Copier le tableau' });
}
const projectsOf = (page: Page) => api<{ id: string; name: string; code: string | null }[]>(page, 'projects.list', {});
const snapshot = async (page: Page, projectId: string) =>
  JSON.stringify([await api(page, 'items.list', { projectId, includeDeleted: true }), await api(page, 'board.get', { projectId, viewKey: 'kanban' }), await api(page, 'history.list', { projectId, limit: 1000 })]);

test('seulement la structure : projet neuf « Copie de … », colonnes et limites copiées, aucune carte ; le tableau d’origine est inchangé ; focus rendu', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Origine', 3);
  const todo = await colId(page, projectId, 'À faire');
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: todo, limit: 5 });
  await api(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const before = await snapshot(page, projectId);
  const cardBox = await page.locator('.kanban-card').first().boundingBox();
  const colBox = await col(page, todo).boundingBox();
  const dialog = await openCopy(page);
  await expect(dialog.getByTestId('board-copy-name')).toBeFocused();
  await expect(dialog.getByTestId('board-copy-name')).toHaveValue('Copie de Origine');
  await expect(dialog.getByRole('radio', { name: 'Seulement la structure' })).toBeChecked();
  for (const phrase of ['Les cartes archivées ne sont pas copiées.', 'Les commentaires, les pièces jointes et la marque « Terminé » ne sont pas copiés.', 'Les dates sont reprises : changez-les si besoin.', 'Aucun droit n’est copié : ce tableau sera à vous seul.', 'Le tableau d’origine n’est pas modifié.']) await expect(dialog.getByTestId('board-copy-promises')).toContainText(phrase);
  await shot(page, 't9-copier-fenetre');
  await dialog.getByTestId('board-copy-submit').click();
  await expect(dialog.getByTestId('board-copy-outcome')).toContainText('Le tableau « Copie de Origine » est créé : 3 colonnes');
  await expect(dialog.getByTestId('board-copy-open')).toBeFocused();
  await shot(page, 't9-copier-resultat');
  const all = await projectsOf(page);
  const copy = all.find((p) => p.name === 'Copie de Origine')!;
  expect(copy.code).toBeNull();
  expect(await api(page, 'items.list', { projectId: copy.id })).toEqual([]);
  const board = await api<{ columns: { id: string; label: string }[]; limits: { columnKey: string; limit: number }[] }>(page, 'board.get', { projectId: copy.id, viewKey: 'kanban' });
  expect(board.columns.map((c) => c.label).sort()).toEqual(['En cours', 'Fait', 'À faire']);
  expect(board.limits).toHaveLength(1);
  expect((await api<{ labels: { name: string }[] }>(page, 'label.get', { projectId: copy.id })).labels.map((l) => l.name)).toEqual(['Urgent']);
  await dialog.getByTestId('board-copy-close').click();
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
  expect(await snapshot(page, projectId)).toBe(before);
  // Colonnes de 154 px et cartes : mêmes tailles qu'avant (aucun bouton ajouté).
  expect(await page.locator('.kanban-card').first().boundingBox()).toEqual(cardBox);
  expect(await col(page, todo).boundingBox()).toEqual(colBox);
  await app.close();
});

test('le tableau avec ses cartes : cartes dans leurs colonnes et leur ordre ; relancer l’application et retrouver la copie ; ouvrir la copie', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Avec cartes', 4);
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [items.find((i) => i.title === 'Carte 4')!.id] });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  const dialog = await openCopy(page);
  await dialog.getByRole('radio', { name: /Le tableau avec ses cartes/ }).click();
  await expect(dialog.getByRole('radio', { name: /Le tableau avec ses cartes/ })).toBeChecked();
  await dialog.getByTestId('board-copy-name').fill('Ma copie');
  await dialog.getByTestId('board-copy-submit').click();
  await expect(dialog.getByTestId('board-copy-outcome')).toContainText('Le tableau « Ma copie » est créé : 3 colonnes, 0 étiquette, 0 modèle de carte, 3 cartes.');
  const copy = (await projectsOf(page)).find((p) => p.name === 'Ma copie')!;
  expect((await api<{ title: string }[]>(page, 'items.list', { projectId: copy.id })).map((i) => i.title).sort()).toEqual(['Carte 1', 'Carte 2', 'Carte 3']);
  await dialog.getByTestId('board-copy-open').click();
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  // Relancer l'application : la copie est toujours là, avec ses cartes.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Ma copie/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await app.close();
});

test('au clavier seul : ouvrir l’entrée, parcourir les choix aux flèches, Échap ferme et le focus revient à « Menu du tableau »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Clavier', 2);
  const before = await snapshot(page, projectId);
  await menu(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Copier le tableau…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Copier le tableau' });
  await expect(dialog.getByTestId('board-copy-name')).toBeFocused();
  await dialog.getByRole('radio', { name: 'Seulement la structure' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('radio', { name: /Le tableau avec ses cartes/ })).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await expect(dialog.getByRole('radio', { name: 'Seulement la structure' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
  expect(await snapshot(page, projectId)).toBe(before);
  expect((await projectsOf(page)).filter((p) => p.name.startsWith('Copie'))).toEqual([]);
  await app.close();
});

test('nom trop long ou vide : la fenêtre dit pourquoi, rien n’est créé ; 200 signes passent', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Noms', 1);
  const dialog = await openCopy(page);
  await dialog.getByTestId('board-copy-name').fill('x'.repeat(201));
  await dialog.getByTestId('board-copy-submit').click();
  await expect(dialog.getByTestId('board-copy-problem')).toHaveText('Ce nom est trop long : 200 signes au plus.');
  await dialog.getByTestId('board-copy-name').fill('   ');
  await dialog.getByTestId('board-copy-submit').click();
  await expect(dialog.getByTestId('board-copy-problem')).toHaveText('Donnez un nom au nouveau tableau.');
  expect((await projectsOf(page)).filter((p) => p.name !== 'Noms')).toEqual([]);
  await dialog.getByTestId('board-copy-name').fill('é'.repeat(200));
  await dialog.getByTestId('board-copy-submit').click();
  await expect(dialog.getByTestId('board-copy-outcome')).toContainText('est créé');
  expect((await projectsOf(page)).some((p) => p.name === 'é'.repeat(200))).toBe(true);
  await app.close();
});

test('changer de tableau remet la fenêtre à zéro ; un projet clos propose encore la copie', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Premier', 1);
  const dialog = await openCopy(page);
  await dialog.getByTestId('board-copy-name').fill('Nom saisi');
  // Quitter la page des projets ferme la fenêtre (le composant est démonté) ; au retour, le nom proposé est celui du projet.
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau tableau' }).click();
  await page.getByLabel('Nom du tableau').fill('Second');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Kanban');
  const second = await openCopy(page);
  await expect(second.getByTestId('board-copy-name')).toHaveValue('Copie de Second');
  await page.keyboard.press('Escape');
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Bilan' });
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Clôturés' }).click();
  await page.getByRole('button', { name: /Premier/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await menu(page).click();
  await expect(page.getByRole('menuitem', { name: 'Copier le tableau…' })).toBeVisible();
  await app.close();
});
