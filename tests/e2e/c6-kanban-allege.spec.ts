/**
 * C6 (audit du 18/12/2026, PIL-10 et GES-09) : tableau en colonnes allégé, à la souris réelle puis au clavier seul.
 * - Chaque carte n'a qu'un bouton « ⋯ » (visible, hors du titre) ; « Étiquettes… » et « Archiver la carte » sont dedans.
 * - La ligne au-dessus des colonnes dit une seule phrase ; plus de « Vos colonnes : à votre idée. » ni de « Changer… ».
 * - Le menu du tableau ne porte que des gestes du tableau.
 * Mesure : nombre de commandes visibles sur le tableau, avant/après (comparé au relevé de l'audit : 26 pour 2 cartes).
 */
import { expect, test } from '@playwright/test';
import { shot, sandbox } from './app';
import { boardMenuButton, setupBoard } from './helpers/tl2-menus';
import { chooseCardMenuEntry } from './helpers/carte-menu';

test('carte allégée : un seul menu « ⋯ », visible, hors du titre ; archiver à la souris puis au clavier ; ligne et menu du tableau', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Projet allégé', 3);
  const card = (ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
  const refs = await page.locator('.kanban-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-item-ref')!));

  // Ligne du tableau : une phrase, « Pourquoi ? », le menu ; rien d'autre.
  const line = page.locator('.kanban-mode-row');
  // `setupBoard` règle ce tableau sur « Non » (rangement libre) : la phrase le dit, seule sur la ligne.
  await expect(line.locator('.kanban-mode-line')).toHaveCount(1);
  await expect(line.locator('.kanban-mode-line')).toHaveText('Déplacer une carte ne change pas son statut (choix du chef de projet)');
  await expect(line).not.toContainText('à votre idée');
  await expect(page.getByRole('button', { name: 'Changer…' })).toHaveCount(0);

  // Chaque carte : le bouton du titre et le seul bouton « ⋯ » ; aucun « Étiquettes » ni « Archiver » visible avant d'ouvrir.
  for (const ref of refs) {
    await expect(card(ref).getByRole('button')).toHaveCount(2);
    await expect(card(ref).getByTestId('kanban-card-menu')).toBeVisible();
    await expect(card(ref).getByTestId('kanban-card-menu')).toHaveText('⋯');
    await expect(card(ref)).not.toContainText('Archiver');
    await expect(card(ref)).not.toContainText('Étiquettes');
    // Le bouton ne recouvre pas le titre (D-392 : un bouton posé sur la carte prenait les clics du titre).
    const title = (await card(ref).locator('.kanban-card-open').boundingBox())!;
    const menu = (await card(ref).getByTestId('kanban-card-menu').boundingBox())!;
    const overlap = !(menu.x >= title.x + title.width || menu.x + menu.width <= title.x || menu.y >= title.y + title.height || menu.y + menu.height <= title.y);
    expect(overlap, `le menu de ${ref} recouvre son titre`).toBe(false);
    expect(menu.height).toBeGreaterThanOrEqual(24);
  }
  const visibleCommands = await page.locator('.kanban-wrap button:visible, .kanban-filter button:visible').count();
  console.log(`[c6] commandes visibles sur le tableau (3 cartes) : ${visibleCommands}`);
  await shot(page, 'c6-kanban-allege');

  // Souris : le menu s'ouvre, entier à l'écran ; « Archiver la carte » archive la carte, « Annuler » la remet.
  const [first, second] = refs as [string, string];
  await card(first).getByTestId('kanban-card-menu').click();
  const list = page.getByRole('menu');
  await expect(list.getByRole('menuitem')).toHaveText(['Étiquettes…', 'Archiver la carte']);
  const box = (await list.boundingBox())!;
  const vp = page.viewportSize() ?? (await page.evaluate(() => ({ width: (globalThis as unknown as { innerWidth: number }).innerWidth, height: (globalThis as unknown as { innerHeight: number }).innerHeight })));
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  await shot(page, 'c6-kanban-menu-carte');
  await page.getByRole('menuitem', { name: 'Archiver la carte' }).click();
  await expect(card(first)).toHaveCount(0);
  await page.getByTestId('kanban-archive-undo').click();
  await expect(card(first)).toHaveCount(1);

  // Clavier seul : Tab depuis le titre atteint « ⋯ », Entrée ouvre sur la première entrée, flèche bas, Entrée archive.
  await card(second).locator('.kanban-card-open').focus();
  await page.keyboard.press('Tab');
  await expect(card(second).getByTestId('kanban-card-menu')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(second).getByTestId('kanban-labels-open')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(second).getByTestId('kanban-card-menu')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(card(second).getByTestId('kanban-card-archive')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(second)).toHaveCount(0);

  // Étiquettes depuis le menu de la carte : la fenêtre de la carte s'ouvre.
  await chooseCardMenuEntry(card(first), 'kanban-labels-open');
  await expect(page.getByRole('dialog', { name: `${first} — Étiquettes` })).toBeVisible();
  await page.keyboard.press('Escape');

  // Menu du tableau : des gestes du tableau seulement.
  await boardMenuButton(page).click();
  const entries = await page.getByRole('menu').getByRole('menuitem').allTextContents();
  for (const gone of ['Exporter le projet…', 'Historique du projet', 'Clôturer le projet…', 'Rouvrir le projet…', 'Automatisations…']) expect(entries).not.toContain(gone);
  expect(entries).toContain('Boutons et cartes qui se répètent…');
  expect(entries).toContain('Règles automatiques…');
  await page.keyboard.press('Escape');
  await app.close();
});
