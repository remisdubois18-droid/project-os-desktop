/**
 * T6a, étape 2 — replier et déplier les colonnes du Kanban, à la souris réelle et au clavier (UC-16 partiel). Replier est un état d'écran :
 * rien n'est écrit, **aucun nombre ne change** (en-tête, limite, bandeau du filtre) ; la bande est plus étroite, les autres colonnes
 * jamais plus étroites qu'avant ; sans repli, aucun style en ligne n'est posé (mise en page identique à celle d'avant T6). Fenêtre
 * d'essai 1280×813 px (813 est la hauteur). Les boutons se cliquent puis on attend l'état. Aucun essai ne dépend du jour.
 */
import { expect, test } from '@playwright/test';
import { sandbox, shot } from './app';
import { api, boardOf, col, colId, colMenu, header, live, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

const width = async (loc: ReturnType<typeof col>) => (await loc.boundingBox())!.width;

test('replier, déplier, tout replier, tout déplier : nombres inchangés, largeurs mesurées, focus rendu, mémoire d’écran seulement', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Repli', 6);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  for (const [ref, column] of [['C-2', doing], ['C-3', doing], ['C-4', done]] as const) await api(page, 'board.placeCard', { itemId: items.find((i) => i.ref === ref)!.id, viewKey: 'kanban', columnId: column });
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: doing, limit: 2 });
  const kanban = page.locator('.kanban');
  await expect(col(page, doing).locator('.kanban-card')).toHaveCount(2);

  // Sans repli : aucun style en ligne, largeur de colonne de la mesure d'avant T6.
  await expect(kanban).not.toHaveAttribute('style', /./);
  const before = await width(col(page, todo));
  console.log(`[e2e] largeur d’une colonne dépliée : ${before} px`);
  expect(Math.round(before)).toBeGreaterThan(100);
  const countOf = (id: string) => header(page, id).locator('.count').textContent();
  const counts = async () => ({ todo: await countOf(todo), doing: await countOf(doing), done: await countOf(done) });
  await expect(header(page, doing).locator('.count')).toContainText('limite atteinte');
  const countsBefore = await counts();

  // Replier « En cours » par son menu : la bande, le focus, les nombres.
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  const band = col(page, doing).getByTestId('kanban-fold-open');
  await expect(band).toBeVisible();
  await expect(band).toHaveAccessibleName('En cours 2 cartes : déplier la colonne');
  await expect(band).toBeFocused();
  await expect(live(page)).toHaveText('Colonne « En cours » repliée.');
  await expect(band).toContainText('2 cartes sur 2 : limite atteinte');
  await expect(page.getByTestId('kanban-fold-help')).toHaveText('Replier ne change rien aux nombres ni au projet.');
  expect([await countOf(todo), await countOf(done)]).toEqual([countsBefore.todo, countsBefore.done]);
  await expect(col(page, doing).locator('.kanban-card')).toHaveCount(0);
  // Largeurs mesurées : la bande est plus étroite qu'une colonne ; les colonnes dépliées ne sont jamais plus étroites qu'avant.
  const folded = await width(col(page, doing));
  const unfoldedNow = await width(col(page, todo));
  expect(folded).toBeLessThan(unfoldedNow);
  expect(unfoldedNow).toBeGreaterThanOrEqual(before - 0.5);
  await expect(kanban).toHaveAttribute('style', /grid-template-columns/);
  await shot(page, 't6-repli-une-colonne');

  // Rien n'est écrit : le tableau lu est le même, la limite est restée.
  const board = await api<{ limits?: { columnKey: string; limit: number }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  expect(board.limits).toEqual([{ columnKey: doing, limit: 2 }]);

  // Le filtre actif et la colonne repliée : le bandeau ne compte pas les cartes d'une colonne repliée.
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await dlg.locator('#kanban-filter-text').fill('Carte 1');
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByTestId('kanban-filter-banner')).toContainText('5 cartes masquées par le filtre');
  await expect(header(page, todo).locator('.count')).toHaveText('1 sur 3');
  await expect(band).toBeVisible();
  await page.getByTestId('kanban-filter-open').click();
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator('#kanban-filter-text').fill('');
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);

  // Déplier : le focus va à l'en-tête de la colonne ; les nombres sont ceux d'avant ; plus de style en ligne.
  await band.click();
  await expect(header(page, doing)).toBeFocused();
  await expect(live(page)).toHaveText('Colonne « En cours » dépliée.');
  expect(await counts()).toEqual(countsBefore);
  await expect(kanban).not.toHaveAttribute('style', /./);
  expect(Math.abs((await width(col(page, todo))) - before)).toBeLessThan(1);

  // Tout replier / tout déplier (menu du tableau) ; la première colonne reste dépliée.
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Tout replier sauf la première' }).click();
  await expect(page.locator('[data-folded]')).toHaveCount(2);
  await expect(live(page)).toHaveText('Toutes les colonnes sont repliées, sauf la première.');
  await expect(col(page, todo).locator('.kanban-col-header')).toBeVisible();
  await page.getByTestId('kanban-board-menu').click();
  await expect(page.getByRole('menuitem', { name: 'Tout replier sauf la première' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Tout déplier' }).click();
  await expect(page.locator('[data-folded]')).toHaveCount(0);
  expect(await counts()).toEqual(countsBefore);

  // La dernière colonne dépliée ne se replie pas : « Replier » disparaît du menu quand les deux autres sont repliées.
  for (const id of [doing, done]) {
    await colMenu(page, id).click();
    await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  }
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Replier la colonne' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await app.close();
});

test('Alt + flèches saute la colonne repliée et le dit ; une colonne repliée ne reçoit pas de carte ; le repli ne survit pas au changement de projet', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Repli clavier', 3);
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  await colMenu(page, doing).click();
  await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  await expect(col(page, doing).getByTestId('kanban-fold-open')).toBeVisible();
  // Alt + flèche droite sur la première carte : elle va dans « Fait », en sautant la bande.
  const card = page.locator('.kanban-card[data-item-ref="C-1"] .kanban-card-open');
  await card.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(col(page, done).locator('.kanban-card[data-item-ref="C-1"]')).toHaveCount(1);
  await expect(live(page)).toContainText('Les colonnes repliées sont sautées.');
  // Une colonne repliée ne reçoit pas de carte au glisser : la bande n'accepte pas le dépôt.
  const accepts = await page.evaluate((id) => {
    type Ev = { defaultPrevented: boolean; dataTransfer: { setData(type: string, value: string): void } };
    const g = globalThis as unknown as { document: { querySelector(s: string): { dispatchEvent(e: Ev): boolean } }; DragEvent: new (type: string, init: unknown) => Ev; DataTransfer: new () => unknown };
    const el = g.document.querySelector(`.kanban-col[data-column-id="${id}"]`);
    const ev = new g.DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: new g.DataTransfer() });
    ev.dataTransfer.setData('text/plain', 'x');
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, doing);
  expect(accepts).toBe(false);
  // Changement de projet et retour : tout est déplié (état d'écran, jamais gardé).
  await api(page, 'projects.create', { name: 'Autre projet', methodKey: 'essai-inexistant' }).catch(() => undefined);
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: /Repli clavier/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await expect(page.locator('[data-folded]')).toHaveCount(0);
  await expect(page.locator('.kanban')).not.toHaveAttribute('style', /./);
  await app.close();
});

test('largeur : cinq colonnes dans la fenêtre d’essai de 1280×813 px, sans style en ligne ; replier une colonne ne rétrécit aucune autre, et tout tient sur une ligne d’en-tête', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Largeur', 2, false, /Méthode simple/, 'action');
  await expect(page.locator('.kanban-col')).toHaveCount(5);
  const kanban = page.locator('.kanban');
  await expect(kanban).not.toHaveAttribute('style', /./);
  const ids = (await boardOf(page, projectId)).columns.map((c) => c.id);
  const widths = async () => Promise.all(ids.map(async (id) => (await col(page, id).boundingBox())!.width));
  const before = await widths();
  console.log(`[e2e] largeurs avant repli : ${before.join(', ')} px`);
  // Mesure du poste d'essai (relevée, non écrite en dur : la fiche citait 154 px sur un autre affichage) ; repli puis dépli la retrouvent.
  expect(before.every((w) => Math.abs(w - before[0]!) < 1)).toBe(true);
  // Un en-tête tient sur une ligne : sa hauteur ne dépasse pas celle d'une ligne de texte avec son bouton.
  const headerHeight = (await header(page, ids[0]!).boundingBox())!.height;
  expect(headerHeight).toBeLessThan(40);
  await colMenu(page, ids[1]!).click();
  await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  await expect(col(page, ids[1]!).getByTestId('kanban-fold-open')).toBeVisible();
  const after = await widths();
  expect(after[1]!).toBeLessThan(before[1]!);
  for (const i of [0, 2, 3, 4]) expect(after[i]!).toBeGreaterThanOrEqual(before[i]! - 0.5);
  expect((await header(page, ids[0]!).boundingBox())!.height).toBeLessThan(40);
  await col(page, ids[1]!).getByTestId('kanban-fold-open').click();
  await expect(kanban).not.toHaveAttribute('style', /./);
  const back = await widths();
  for (let i = 0; i < ids.length; i++) expect(Math.abs(back[i]! - before[i]!)).toBeLessThan(1);
  await app.close();
});
