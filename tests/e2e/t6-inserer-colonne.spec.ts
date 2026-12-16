/**
 * T6a, étape 3 — insérer une colonne à gauche ou à droite, déplacer par le menu et au clavier (Alt + Maj + flèche), à la souris réelle et au
 * clavier (UC-16 partiel, UC-37, UC-42). Plafond de 30 colonnes (archivées comprises) ; **la colonne des cartes nouvelles ne change pas sans que la
 * phrase le dise** ; tableau en lecture seule : aucune prise, aucune entrée. Les boutons se cliquent puis on attend l'état.
 */
import { expect, test } from '@playwright/test';
import { sandbox, shot } from './app';
import { api, boardOf, col, colId, colMenu, header, live, orderOf, setupFree, shownOrder } from './helpers/t6-colonnes';

const intakeOf = async (page: import('@playwright/test').Page, projectId: string) => (await api<{ intakeColumnId: string | null }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).intakeColumnId;

test('insérer à gauche de la première : la colonne apparaît, la phrase dit que « À faire » reste celle des cartes nouvelles, les cartes ne bougent pas ; à droite : rien à dire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Insérer', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  expect(await intakeOf(page, projectId)).toBeNull();

  // À gauche de la première, au clavier : menu, entrée, fenêtre, nom, Entrée.
  await colMenu(page, todo).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Ajouter une colonne à gauche…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter une colonne à gauche de « À faire »' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Nom de la colonne')).toBeFocused();
  await dialog.getByLabel('Nom de la colonne').fill('Idées');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect.poll(() => orderOf(page, projectId)).toEqual(['Idées', 'À faire', 'En cours', 'Fait']);
  await expect(live(page)).toContainText('Colonne « Idées » ajoutée à gauche de « À faire ».');
  await expect(live(page)).toContainText('« À faire » reste la colonne des cartes nouvelles : aucune carte n’a changé de colonne.');
  expect(await intakeOf(page, projectId)).toBe(todo);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(3);
  const ideas = await colId(page, projectId, 'Idées');
  await expect(header(page, ideas)).toBeFocused();
  await shot(page, 't6-inserer-a-gauche');

  // À droite : la première ne change pas, aucune phrase sur la colonne des cartes nouvelles.
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Ajouter une colonne à droite…' }).click();
  await page.getByRole('dialog', { name: 'Ajouter une colonne à droite de « En cours »' }).getByLabel('Nom de la colonne').fill('Revue');
  await page.keyboard.press('Enter');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['Idées', 'À faire', 'En cours', 'Revue', 'Fait']);
  await expect(live(page)).toHaveText('Colonne « Revue » ajoutée à droite de « En cours ».');

  // Nom invalide : la fenêtre reste ouverte et dit pourquoi ; rien n'est écrit.
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Ajouter une colonne à gauche…' }).click();
  const again = page.getByRole('dialog', { name: 'Ajouter une colonne à gauche de « En cours »' });
  await again.getByLabel('Nom de la colonne').fill('   ');
  await again.getByTestId('kanban-insert-submit').click();
  await expect(again.getByTestId('kanban-insert-error')).toHaveText('Le nom de la colonne est obligatoire.');
  await page.keyboard.press('Escape');
  await expect(again).toBeHidden();
  expect(await orderOf(page, projectId)).toHaveLength(5);
  await app.close();
});

test('déplacer par le menu et au clavier (Alt + Maj + flèche) : le focus reste sur l’en-tête, la place est annoncée, les bords sont dits ; Alt + flèches seules restent aux cartes', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Déplacer', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');

  // Menu : « Déplacer à gauche » n'est pas proposé sur la première colonne, « Déplacer à droite » ne l'est pas sur la dernière.
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Déplacer à gauche' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Déplacer à droite' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await colMenu(page, done).click();
  await expect(page.getByRole('menuitem', { name: 'Déplacer à droite' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Menu : « En cours » à gauche → elle devient première ; « À faire » garde les cartes sans colonne (point 4).
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Déplacer à gauche' }).click();
  await expect.poll(() => orderOf(page, projectId)).toEqual(['En cours', 'À faire', 'Fait']);
  await expect(live(page)).toContainText('Colonne « En cours » : 1re sur 3');
  await expect(live(page)).toContainText('« À faire » reste la colonne des cartes nouvelles');
  expect(await intakeOf(page, projectId)).toBe(todo);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(3);

  // Clavier : Alt + Maj + flèche droite sur l'en-tête de « En cours » ; le focus reste sur son en-tête, la place est annoncée.
  await header(page, doing).focus();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);
  await expect(live(page)).toHaveText('Colonne « En cours » : 2e sur 3');
  await expect(header(page, doing)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  // L'écran doit avoir pris le nouvel ordre (phrase de place dite) avant l'appui suivant, comme à l'étape précédente.
  await expect(live(page)).toHaveText('Colonne « En cours » : 3e sur 3');
  await expect(header(page, doing)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect(live(page)).toHaveText('Cette colonne est déjà la dernière.');
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  // D-373 (recette Windows du 16/12/2026) : deux appuis coup sur coup, sans attendre l'écran ; le second n'est plus perdu.
  await header(page, doing).focus();
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['En cours', 'À faire', 'Fait']);
  await expect(live(page)).toHaveText('Colonne « En cours » : 1re sur 3');
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  await expect(live(page)).toHaveText('Colonne « En cours » : 3e sur 3');
  // Dans un champ de saisie (renommage), la touche n'est pas prise.
  await header(page, todo).getByTestId('kanban-col-title').click();
  await expect(page.getByLabel('Nom de la colonne')).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  await page.keyboard.press('Escape');
  // Alt + flèches seules restent aux cartes (D1A) : la carte change de colonne, aucune colonne ne bouge.
  const card = page.locator('.kanban-card[data-item-ref="C-1"] .kanban-card-open');
  await card.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(col(page, done).locator('.kanban-card[data-item-ref="C-1"]')).toHaveCount(1);
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  await app.close();
});

test('plafond de 30 colonnes, archivées comprises ; insertion à gauche de l’unique colonne visible ; lecture seule : aucune entrée d’insertion ni de déplacement', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Plafond', 2);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  // Une seule colonne visible : les deux autres sont archivées.
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: doing });
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: done });
  await expect(page.locator('.kanban-col')).toHaveCount(1);
  await colMenu(page, todo).click();
  await page.getByRole('menuitem', { name: 'Ajouter une colonne à gauche…' }).click();
  await page.getByRole('dialog').getByLabel('Nom de la colonne').fill('Avant tout');
  await page.keyboard.press('Enter');
  await expect.poll(() => shownOrder(page)).toEqual(['Avant tout', 'À faire']);
  expect(await intakeOf(page, projectId)).toBe(todo);
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(2);
  await expect(live(page)).toContainText('« À faire » reste la colonne des cartes nouvelles');

  // 30 colonnes : 3 + « Avant tout » = 4 ; on en crée 26 de plus d'un coup (le plafond compte les archivées).
  for (let k = 0; k < 3; k++) await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: Array.from({ length: k === 2 ? 6 : 10 }, (_, i) => ({ label: `Colonne ${k}-${i}`, rank: `zz${k}${String(i).padStart(2, '0')}` })) });
  expect((await boardOf(page, projectId)).columns).toHaveLength(30);
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: /Ajouter une colonne/ })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Déplacer à gauche' })).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Projet clos : aucune entrée d'insertion ni de déplacement ; seul le repli.
  const p = (await api<{ id: string; rev: number }[]>(page, 'projects.list', {})).find((x) => x.id === projectId)!;
  await api(page, 'projects.close', { id: p.id, rev: p.rev, kind: 'approved', comment: 'Terminé' });
  await expect(header(page, todo)).not.toHaveAttribute('draggable', 'true');
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem').filter({ hasText: /Ajouter une colonne|Déplacer/ })).toHaveCount(0);
  await app.close();
});
