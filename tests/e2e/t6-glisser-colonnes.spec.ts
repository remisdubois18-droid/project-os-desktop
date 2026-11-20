/**
 * T6a, étape 3 — glisser les colonnes du Kanban par leur en-tête, à la souris réelle (UC-16 partiel, UC-37, UC-42). Une colonne glissée
 * à gauche, à droite, en première, en dernière ; l'ordre est retrouvé après relance ; deux colonnes de même nom ; une colonne archivée
 * intercalée ; une colonne repliée glissée ; **un glisser de colonne n'est jamais lu comme une carte**, le glisser d'une carte reste
 * celui d'avant ; la première colonne qui change laisse les cartes sans colonne où elles étaient (point 4) ; lecture seule : aucune prise.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { dragCardToColumn } from './helpers/kanban';
import { api, boardOf, col, colId, colMenu, header, live, orderOf, setupFree, shownOrder, dragColumn } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

test('glisser une colonne : à droite, à gauche, en première, en dernière ; relancer l’application retrouve l’ordre ; les cartes ne bougent pas', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Glisser', 4);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  expect((await boardOf(page, projectId)).placements).toEqual([]); // aucune carte rangée : toutes arrivent dans la première colonne
  await expect(header(page, todo)).toHaveAttribute('draggable', 'true');
  await expect(header(page, todo)).toHaveAccessibleName('Colonne « À faire », 1re sur 3');

  // « Fait » à gauche de « À faire » : elle devient la première ; « À faire » garde les cartes sans colonne.
  await dragColumn(page, done, todo, 'left', async () => {
    // Pendant le glisser : la colonne glissée est estompée, un trait d'insertion est porté par la colonne voisine, l'en-tête est une « main ».
    await expect(col(page, done)).toHaveClass(/col-dragging/);
    await expect(col(page, todo)).toHaveClass(/col-drop-before/);
    await expect(page.locator('.col-drop-before, .col-drop-after')).toHaveCount(1);
    expect(await header(page, done).evaluate((e) => (globalThis as unknown as { getComputedStyle(x: unknown): { cursor: string } }).getComputedStyle(e).cursor)).toBe('grab');
  });
  await expect.poll(() => orderOf(page, projectId)).toEqual(['Fait', 'À faire', 'En cours']);
  await expect(page.locator('.col-drop-before, .col-drop-after, .col-dragging')).toHaveCount(0);
  await expect.poll(() => shownOrder(page)).toEqual(['Fait', 'À faire', 'En cours']);
  await expect(live(page)).toContainText('« À faire » reste la colonne des cartes nouvelles');
  await expect(col(page, todo).locator('.kanban-card')).toHaveCount(4);
  await expect(col(page, done).locator('.kanban-card')).toHaveCount(0);
  expect((await api<{ intakeColumnId: string | null }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).intakeColumnId).toBe(todo);
  // Les cartes sans colonne sont désormais rangées dans « À faire » (par la même opération) : rien n'a changé à l'écran.
  const placementsKept = (await boardOf(page, projectId)).placements;
  expect(placementsKept).toHaveLength(4);
  expect(placementsKept.every((p) => p.columnId === todo)).toBe(true);
  await shot(page, 't6-glisser-colonne-en-premiere');

  // En dernière : « Fait » à droite de « En cours » (aucun changement de première colonne).
  await dragColumn(page, done, doing, 'right');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);
  // En première, puis à droite de la première, puis à gauche d'une colonne du milieu.
  await dragColumn(page, doing, todo, 'left');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['En cours', 'À faire', 'Fait']);
  await dragColumn(page, doing, todo, 'right');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);
  await expect(live(page)).toContainText('Colonne « En cours » : 2e sur 3');
  // Aucune carte n'a changé de colonne (ni rangement, ni lecture d'une colonne comme une carte).
  expect((await boardOf(page, projectId)).placements).toEqual(placementsKept);
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Relancer l'application : l'ordre est retrouvé.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Glisser/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => shownOrder(page)).toEqual(['À faire', 'En cours', 'Fait']);
  await app.close();
});

test('un glisser de colonne n’est jamais une carte ; le glisser d’une carte reste celui d’avant ; deux colonnes de même nom ; colonne archivée intercalée ; colonne repliée glissée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Glisser deux', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  // Le glisser d'une carte reste inchangé : C-1 va dans « En cours » (et c'est bien le tableau qui le range).
  await dragCardToColumn(page, 'C-1', { id: doing });
  await expect(col(page, doing).locator('.kanban-card[data-item-ref="C-1"]')).toHaveCount(1);
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);

  // Une colonne lâchée sur la zone des cartes d'une autre colonne ne devient pas une carte : aucun rangement ni message d'erreur.
  const placements = (await boardOf(page, projectId)).placements;
  await dragColumn(page, done, doing, 'left');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['À faire', 'Fait', 'En cours']);
  expect((await boardOf(page, projectId)).placements).toEqual(placements);
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Deux colonnes de même nom : la bonne est déplacée (par identifiant).
  await api(page, 'board.createColumn', { projectId, viewKey: 'kanban', label: 'Fait', rank: 'zzzz' });
  await expect(page.locator('.kanban-col')).toHaveCount(4);
  const twin = (await boardOf(page, projectId)).columns.find((c) => c.label === 'Fait' && c.id !== done)!.id;
  await dragColumn(page, twin, todo, 'left');
  await expect.poll(() => orderOf(page, projectId)).toEqual(['Fait', 'À faire', 'Fait', 'En cours']);
  const first = (await boardOf(page, projectId)).columns.sort((a, b) => (a.rank < b.rank ? -1 : 1))[0]!;
  expect(first.id).toBe(twin);

  // Colonne archivée intercalée : « Fait » (la première, d'origine) est archivée entre « À faire » et « En cours » ; la colonne glissée se place
  // juste avant la colonne visible qui suit (« En cours »), donc après l'archivée, qui garde son rang (limite écrite : une insertion entre deux
  // colonnes visibles peut se placer d'un côté ou de l'autre d'une archivée intercalée ; le calcul compte son rang, jamais il ne le saute).
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: done });
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await dragColumn(page, twin, todo, 'right');
  await expect.poll(() => shownOrder(page)).toEqual(['À faire', 'Fait', 'En cours']);
  const ranked = async () => (await boardOf(page, projectId)).columns.sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id < b.id ? -1 : 1)).map((c) => c.id);
  expect(await ranked()).toEqual([todo, done, twin, doing]);
  await api(page, 'board.restoreColumn', { projectId, viewKey: 'kanban', id: done });
  await expect(page.locator('.kanban-col')).toHaveCount(4);
  await expect.poll(() => shownOrder(page)).toEqual(['À faire', 'Fait', 'Fait', 'En cours']);

  // Une colonne repliée se glisse par sa bande.
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  await expect(col(page, doing).getByTestId('kanban-fold-open')).toBeVisible();
  const before = await orderOf(page, projectId);
  await dragColumn(page, doing, done, 'right');
  await expect.poll(() => orderOf(page, projectId)).not.toEqual(before);
  await expect(col(page, doing).getByTestId('kanban-fold-open')).toBeVisible();
  await app.close();
});

test('lecture seule et droits : un projet clos n’a aucune prise de glisser ; seul le repli reste offert', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Lecture seule', 1);
  const todo = await colId(page, projectId, 'À faire');
  await expect(header(page, todo)).toHaveAttribute('draggable', 'true');
  const p = (await api<{ id: string; rev: number }[]>(page, 'projects.list', {})).find((x) => x.id === projectId)!;
  await api(page, 'projects.close', { id: p.id, rev: p.rev, kind: 'approved', comment: 'Terminé' });
  await expect(page.getByTestId('kanban-board-menu-note').or(page.locator('.kanban-col').first())).toBeVisible();
  await expect(header(page, todo)).not.toHaveAttribute('draggable', 'true');
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Replier la colonne']);
  await page.keyboard.press('Escape');
  await header(page, todo).focus();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  expect(await orderOf(page, projectId)).toEqual(['À faire', 'En cours', 'Fait']);
  await app.close();
  void join;
});
