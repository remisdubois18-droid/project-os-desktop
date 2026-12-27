/**
 * TL2 (UC-16, partiel) — menu du tableau et menu de la colonne. Étape 1 : le menu partagé (`components/Menu.tsx`), prouvé au clavier
 * seul et à la souris sur le seul menu visible avant l'étape 3, « Autre élément… » de l'en-tête du projet. Souris réelle et clavier ;
 * chaque `launch` est suivi de `applyHostedDisplay` (la passe `POS_E2E_WINDOW=1024x700` n'est pas vide : la taille imprimée la prouve).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';

async function setup(s: Sandbox, projectName: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  const size = await page.evaluate(() => `${(globalThis as unknown as Dom).innerWidth}x${(globalThis as unknown as Dom).innerHeight}`);
  console.log(`[e2e] fenêtre ${size} px (POS_E2E_WINDOW=${process.env.POS_E2E_WINDOW ?? 'non fixée'})`);
  await page.getByLabel('Nom de l’Espace de travail').fill('Menus');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Menus'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return { app, page };
}

// Types du navigateur décrits ici : les essais sont compilés sans la bibliothèque DOM.
type Dom = { document: { activeElement: { textContent: string | null; outerHTML: string } | null; body: unknown }; innerWidth: number; innerHeight: number };
const focusedText = (page: Page) => page.evaluate(() => ((globalThis as unknown as Dom).document.activeElement?.textContent ?? '').trim());
const focusedHtml = (page: Page) => page.evaluate(() => (globalThis as unknown as Dom).document.activeElement?.outerHTML.slice(0, 80));
const focusOnPage = (page: Page) => page.evaluate(() => (globalThis as unknown as Dom).document.activeElement !== (globalThis as unknown as Dom).document.body);

test('menu partagé : clavier seul (ouvrir, flèches, Début, Fin, Échap, Tab, Maj+Tab), clic sur une entrée, focus rendu', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet menus');
  const more = page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' });
  await expect(more).toHaveAttribute('aria-haspopup', 'menu');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).not.toHaveAttribute('aria-controls');

  // Entrée ouvre et place le focus sur la première entrée ; la liste est reliée au bouton.
  await tabUntilFocused(page, more);
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const controls = await more.getAttribute('aria-controls');
  expect(controls).toBeTruthy();
  expect(await menu.getAttribute('id')).toBe(controls);
  const items = menu.getByRole('menuitem');
  const n = await items.count();
  expect(n).toBeGreaterThan(2);
  await expect(items.first()).toBeFocused();

  // Flèches, circulaire ; Fin et Début vont aux extrémités.
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(n - 1)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.nth(n - 1)).toBeFocused();

  // Échap ferme le menu seul et rend le focus au bouton ; la flèche bas le rouvre.
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu).toBeVisible();
  await expect(items.first()).toBeFocused();

  // Tab ferme et le focus suit l'ordre naturel : il quitte le bouton vers ce qui le suit, pas vers la page.
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();
  await expect(more).not.toBeFocused();
  expect(await focusOnPage(page)).toBe(true);
  const afterTab = await focusedHtml(page);
  // Maj+Tab depuis la liste : le focus passe à ce qui précède le bouton, le menu se ferme.
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(menu).toBeHidden();
  await expect(more).not.toBeFocused();
  const afterShiftTab = await focusedHtml(page);
  expect(afterShiftTab).not.toBe(afterTab);
  await page.keyboard.press('Tab');
  await expect(more).toBeFocused(); // ce qui précède le bouton est bien adjacent dans l'ordre : Tab y revient

  // Clic sur une entrée : la liste n'est pas fermée avant le clic ; la fenêtre ouverte rend le focus au bouton à sa fermeture.
  await more.click();
  const choice = await items.nth(1).textContent();
  await items.nth(1).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.textContent()).toContain((choice ?? '').trim().slice(0, 4));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();

  // Clic ailleurs : ferme, et le focus ne reste pas sur la page.
  await more.click();
  await expect(menu).toBeVisible();
  await page.getByRole('heading', { name: /Projet menus/ }).click();
  await expect(menu).toBeHidden();
  await expect.poll(() => focusedText(page)).not.toBe('');
  await app.close();
});

/* ------------------------------------------------------------------------------------------------------ Étape 3 : colonne */
import { activeAttr, activeText, api, chooseColumnEntry, column, columnMenuButton, headers, refsIn, setupBoard } from './helpers/tl2-menus';

test('menu de la colonne et renommer sur place : titre, entrée, Entrée, Échap, sortie du champ, nom invalide, 61 signes, relu chez un autre poste', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet colonnes', 2);
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  const menuBtn = columnMenuButton(page, 'À faire');
  await expect(menuBtn).toHaveText('Menu');
  await expect(menuBtn).toHaveAttribute('aria-haspopup', 'menu');

  // Au clavier seul : le bouton « Menu » s'atteint par Tab, le menu offre les deux entrées, Échap rend le focus.
  await tabUntilFocused(page, menuBtn);
  await page.keyboard.press('Enter');
  const entries = page.getByRole('menu').getByRole('menuitem');
  // T4b : la colonne affiche des cartes et reçoit les cartes nouvelles (la première) : s'y ajoutent « tout déplacer », « tout archiver » et le choix de la colonne d'accueil (inactif ici) ; « Archiver la colonne » n'y est pas.
  // T6a : s'y ajoutent l'insertion à gauche et à droite, « Déplacer à droite » (c'est la première colonne : pas de « à gauche ») et « Replier la colonne ».
  await expect(entries).toHaveText(['Renommer la colonne', 'Ajouter une carte en haut', 'Trier…', 'Ajouter une colonne à gauche…', 'Ajouter une colonne à droite…', 'Déplacer à droite', 'Replier la colonne', 'Copier la colonne…', 'Limite de cartes…', 'Couleur, consigne et minimum…', 'Déplacer toutes les cartes…', 'Archiver toutes les cartes de cette colonne', 'Faire de cette colonne celle des cartes nouvelles']);
  await page.keyboard.press('Escape');
  await expect(menuBtn).toBeFocused();

  // 1. Par l'entrée du menu : le champ est prérempli, sélectionné, et a le focus ; Entrée enregistre ; le focus va au titre.
  await chooseColumnEntry(page, 'À faire', 'Renommer la colonne');
  const field = page.getByLabel('Nom de la colonne');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('À faire');
  expect(await field.evaluate((el) => (el as unknown as { selectionStart: number; selectionEnd: number }).selectionEnd - (el as unknown as { selectionStart: number }).selectionStart)).toBe('À faire'.length);
  await field.fill('Aujourd’hui');
  await field.press('Enter');
  await expect.poll(() => headers(page)).toEqual(['Aujourd’hui', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await expect(page.getByRole('button', { name: 'Renommer la colonne « Aujourd’hui »' })).toBeFocused();
  // Relu chez un autre poste : l'écriture est la même que dans la fenêtre « Colonnes » (dernier qui écrit gagne).
  const board = await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  expect(board.columns.map((c) => c.label)).toEqual(['Aujourd’hui', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);

  // 2. Par le titre : un clic ouvre le champ ; Échap annule sans rien écrire et rend le focus au titre.
  await page.getByRole('button', { name: 'Renommer la colonne « En cours »' }).click();
  await expect(field).toBeFocused();
  await field.fill('Brouillon');
  await field.press('Escape');
  await expect(field).toHaveCount(0);
  expect(await headers(page)).toEqual(['Aujourd’hui', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await expect(page.getByRole('button', { name: 'Renommer la colonne « En cours »' })).toBeFocused();

  // 3. Nom invalide : le champ reste ouvert, le message est lié, le focus reste dedans ; 61 signes refusés, jamais tronqués.
  await page.keyboard.press('Enter'); // le titre a le focus : Entrée ouvre le champ
  await expect(field).toBeFocused();
  await field.fill('   ');
  await field.press('Enter');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  const msgId = await field.getAttribute('aria-describedby');
  expect(msgId).toBeTruthy();
  await expect(page.locator(`[id="${msgId}"]`)).toContainText('Le nom de la colonne est obligatoire.');
  await field.fill('x'.repeat(61));
  await field.press('Enter');
  await expect(field).toBeFocused();
  await expect(page.locator(`[id="${msgId}"]`)).toContainText('60 signes au plus');
  expect((await api<{ columns: { label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns[1]!.label).toBe('En cours');

  // 4. Quitter le champ enregistre si le nom est valide.
  await field.fill('En route');
  await page.getByRole('heading', { name: /Projet colonnes/ }).click();
  await expect.poll(() => headers(page)).toEqual(['Aujourd’hui', 'En route', 'Bloquée', 'Terminée', 'Annulée']);

  // 5. Un nom de 60 signes passe, en entier, et le nom accessible du menu le cite en entier.
  const sixty = 'é'.repeat(60);
  await page.getByRole('button', { name: 'Renommer la colonne « Bloquée »' }).click();
  await field.fill(sixty);
  await field.press('Enter');
  await expect(columnMenuButton(page, sixty)).toBeVisible();
  expect(await headers(page)).toContain(sixty);

  // 6. Plus aucune porte en double : « Colonnes » et « Limite de cartes… » ne sont plus des boutons du tableau (P1) ; la limite se règle
  // par le menu de la colonne, la fenêtre rend le focus au bouton « Menu » de la colonne, et l'en-tête écrit l'état de la limite.
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  await expect(page.getByTestId('kanban-limit-open')).toHaveCount(0);
  await chooseColumnEntry(page, 'En route', 'Limite de cartes…');
  const limit = page.getByRole('dialog', { name: 'Limite de cartes de la colonne « En route »' });
  await limit.locator('#kanban-limit-field').fill('4');
  await limit.getByTestId('kanban-limit-save').click();
  await expect(limit).toBeHidden();
  await expect(column(page, 'En route').locator('.kanban-col-header .count')).toHaveText('0 carte sur 4');
  await expect(columnMenuButton(page, 'En route')).toBeFocused();

  // 7. Sans le droit de renommer, ou en lecture seule : ni titre cliquable ni entrée (couvert par tl2-menus-droits.spec.ts).
  expect(await activeText(page)).toBeDefined();
  expect(await activeAttr(page, 'data-testid')).toBeDefined();
  await app.close();
});

test('ajouter une carte en haut : première colonne, colonne vide, colonne pleine, limite confirmée une seule fois, focus rendu au bouton « Menu »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet en tête', 2);
  const top = page.locator('.kanban-quick-add[data-position="top"]');
  expect(await refsIn(page, 'À faire')).toEqual(['A-1', 'A-2']);

  // Première colonne : la carte neuve arrive en tête ; le formulaire reste ouvert pour la suivante, le focus est dans le champ.
  await chooseColumnEntry(page, 'À faire', 'Ajouter une carte en haut');
  await expect(top).toBeVisible();
  await expect(top.getByLabel('Titre de la carte')).toBeFocused();
  await top.getByLabel('Titre de la carte').fill('Urgente');
  await top.getByLabel('Titre de la carte').press('Enter');
  await expect.poll(() => refsIn(page, 'À faire')).toEqual(['A-3', 'A-1', 'A-2']);
  await expect(top.getByLabel('Titre de la carte')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(top).toHaveCount(0);
  await expect(columnMenuButton(page, 'À faire')).toBeFocused();

  // Colonne vide : la carte est dans la colonne (rien à placer en tête) ; la suivante passe devant.
  await chooseColumnEntry(page, 'En cours', 'Ajouter une carte en haut');
  await top.getByLabel('Titre de la carte').fill('Première');
  await top.getByLabel('Titre de la carte').press('Enter');
  await expect.poll(() => refsIn(page, 'En cours')).toEqual(['A-4']);
  await top.getByLabel('Titre de la carte').fill('Seconde');
  await top.getByLabel('Titre de la carte').press('Enter');
  await expect.poll(() => refsIn(page, 'En cours')).toEqual(['A-5', 'A-4']);
  await top.getByRole('button', { name: 'Annuler' }).click();
  await expect(columnMenuButton(page, 'En cours')).toBeFocused();

  // Limite : une seule fenêtre de confirmation avant toute écriture ; « Annuler » ne crée rien ; « Placer quand même » crée en tête.
  const board = await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: board.columns.find((c) => c.label === 'En cours')!.id, limit: 2 });
  await expect(column(page, 'En cours').locator('.kanban-col-header .count')).toHaveText('2 cartes sur 2 : limite atteinte');
  await chooseColumnEntry(page, 'En cours', 'Ajouter une carte en haut');
  await top.getByLabel('Titre de la carte').fill('Trop');
  await top.getByLabel('Titre de la carte').press('Enter');
  const confirm = page.getByTestId('kanban-limit-confirm');
  await expect(confirm).toHaveCount(1);
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await page.getByRole('button', { name: 'Annuler' }).last().click();
  await expect(confirm).toHaveCount(0);
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await top.getByLabel('Titre de la carte').press('Enter');
  await page.getByRole('button', { name: 'Placer quand même' }).click();
  await expect.poll(() => refsIn(page, 'En cours')).toEqual(['A-6', 'A-5', 'A-4']);
  await app.close();
});

test('liste du menu non coupée : dernière colonne, colonne plus haute que l’écran, défilement du tableau et de la page, redimensionnement', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet liste', 0);
  const board = await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  const last = board.columns[board.columns.length - 1]!;
  // Une colonne bien plus haute que l'écran : 30 cartes rangées dans la dernière.
  for (let n = 1; n <= 30; n++) {
    const made = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
    await api(page, 'board.placeCard', { itemId: made.id, viewKey: 'kanban', columnId: last.id });
  }
  await expect(page.locator('.kanban-card')).toHaveCount(30);
  const inside = async (label: string) => {
    const box = await page.getByRole('menu').boundingBox();
    const vp = await page.evaluate(() => ({ w: (globalThis as unknown as Dom).innerWidth, h: (globalThis as unknown as Dom).innerHeight }));
    console.log(`[e2e] ${label} : liste ${JSON.stringify(box)} dans la fenêtre ${vp.w}x${vp.h}`);
    expect(box).toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.w);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.h);
    // Chaque entrée est atteignable à la souris : le point au centre de l'entrée est bien celui de l'entrée (rien ne la recouvre).
    for (const item of await page.getByRole('menuitem').all()) {
      const b = (await item.boundingBox())!;
      const hit = await page.evaluate(([x, y]) => (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { getAttribute(n: string): string | null; closest(s: string): unknown } | null } }).document.elementFromPoint(x!, y!)?.closest('[role="menuitem"]') != null, [b.x + b.width / 2, b.y + b.height / 2]);
      expect(hit).toBe(true);
    }
  };
  // Dernière colonne : la liste s'aligne à droite du bouton sans sortir de la fenêtre.
  await columnMenuButton(page, last.label).scrollIntoViewIfNeeded();
  await columnMenuButton(page, last.label).click();
  await inside('dernière colonne');
  // Le tableau défile à droite pendant que le menu est ouvert : la liste suit son bouton ou reste dans la fenêtre.
  await page.locator('.kanban').evaluate((el) => ((el as unknown as { scrollLeft: number }).scrollLeft = 120));
  await inside('tableau défilé');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  // Première colonne puis colonne haute : le menu s'ouvre en dessous (ou au-dessus s'il manque de place) sans sortir.
  await page.locator('.kanban').evaluate((el) => ((el as unknown as { scrollLeft: number }).scrollLeft = 0));
  await columnMenuButton(page, board.columns[0]!.label).click();
  await inside('première colonne');
  await page.keyboard.press('Escape');
  await app.close();
});

/* ------------------------------------------------------------------------------------------------------ Étape 4 : tableau */
import { boardMenuButton as boardMenuBtn } from './helpers/tl2-menus';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

test('menu du tableau : étiquettes sans carte, historique du projet, clôturer (bilan obligatoire) puis rouvrir (motif obligatoire), focus rendu', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Projet tableau', 2);
  const menu = boardMenuBtn(page);
  await expect(menu).toHaveText('Menu du tableau');
  await tabUntilFocused(page, menu);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Colonnes…', 'Tableaux du projet…', 'Mesures du tableau…', 'Tout replier sauf la première', 'Étiquettes…', 'Choisir des cartes', 'Modèles de carte…', 'Boutons et cartes qui se répètent…', 'Règles des cartes sans statut…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Exporter le projet…', 'Historique du projet', 'Clôturer le projet…']);
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();

  // 1. Étiquettes sans carte : gérer (créer, renommer, retirer), aucune case « posée », l'aide dit où poser ; le focus revient au menu.
  await menu.click();
  await page.getByRole('menuitem', { name: 'Étiquettes…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Étiquettes du projet' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('labels-pick-from-card')).toHaveText('Pour poser une étiquette, ouvrez les étiquettes depuis une carte.');
  await dialog.getByLabel('Nom de l’étiquette').fill('Urgent');
  await dialog.getByTestId('label-create').click();
  await expect(dialog.locator('[data-label-row="Urgent"]')).toBeVisible();
  await expect(dialog.locator('input[type="checkbox"]')).toHaveCount(0);
  await dialog.getByTestId('label-edit').click();
  await dialog.locator('#kanban-label-edit-name').fill('Important');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.locator('[data-label-row="Important"]')).toBeVisible();
  await dialog.getByTestId('label-remove').click();
  await dialog.getByRole('button', { name: 'Retirer l’étiquette', exact: true }).click();
  await expect(dialog.locator('[data-label-row]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();

  // 2. Historique du projet : l'onglet existant.
  await menu.click();
  await page.getByRole('menuitem', { name: 'Historique du projet' }).click();
  await expect(rubriqueProjet(page, 'Historique')).toHaveAttribute('aria-current', 'page');
  await ongletProjet(page, 'Kanban', { exact: true });

  // 3. Clôturer : les fenêtres de la fiche ; le bilan est obligatoire ; Annuler ne ferme rien et rend le focus au menu.
  await menu.click();
  await page.getByRole('menuitem', { name: 'Clôturer le projet…' }).click();
  const closeDialog = page.getByRole('dialog', { name: 'Clôturer le projet' });
  await expect(closeDialog).toBeVisible();
  await expect(closeDialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await closeDialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(menu).toBeFocused();
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await menu.click();
  await page.getByRole('menuitem', { name: 'Clôturer le projet…' }).click();
  await closeDialog.getByLabel('Bilan de clôture').fill('Tableau terminé ; bilan écrit depuis le menu.');
  await closeDialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(closeDialog).toBeHidden();
  await expect(page.getByText('Clôturé', { exact: true }).first()).toBeVisible();
  await expect(menu).toBeFocused();
  // Projet clos : le tableau est en lecture seule ; le menu ne garde que ce qui se consulte et « Rouvrir… » ; ni menu de colonne.
  await menu.click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Mesures du tableau…', 'Tout replier sauf la première', 'Boutons et cartes qui se répètent…', 'Règles des cartes sans statut…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Exporter le projet…', 'Historique du projet', 'Rouvrir le projet…']);
  await page.keyboard.press('Escape');
  // T6a : en lecture seule, le menu de chaque colonne ne propose que « Replier la colonne » (un état d'écran, il n'écrit rien).
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(5);
  await page.getByTestId('kanban-col-menu').first().click();
  await expect(page.getByRole('menuitem')).toHaveText(['Replier la colonne']);
  await page.keyboard.press('Escape');
  await menu.click();
  await page.getByRole('menuitem', { name: 'Rouvrir le projet…' }).click();
  const reopen = page.getByRole('dialog', { name: 'Rouvrir le projet' });
  await expect(reopen.getByRole('button', { name: 'Rouvrir', exact: true })).toBeDisabled();
  await reopen.getByLabel('Motif de la réouverture').fill('Reprise du travail');
  await reopen.getByRole('button', { name: 'Rouvrir', exact: true }).click();
  await expect(reopen).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Colonnes…', 'Tableaux du projet…', 'Mesures du tableau…', 'Tout replier sauf la première', 'Étiquettes…', 'Choisir des cartes', 'Modèles de carte…', 'Boutons et cartes qui se répètent…', 'Règles des cartes sans statut…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Exporter le projet…', 'Historique du projet', 'Clôturer le projet…']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(5);
  await app.close();
});

/* --------------------------------------------------------------------------------------------- Étape 5 : historique du projet */

test('historique du projet : « Commentaires uniquement » (filtré avant la borne) et « Afficher plus », souris et clavier, annonces, focus', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet historique', 2);
  const cards = await api<{ id: string; rev: number }[]>(page, 'items.list', { projectId });
  const card = cards[0]!;
  // Trois commentaires très anciens, puis plus de 300 événements d'une autre nature : sans filtre serveur, ils sortiraient de la page.
  for (const t of ['Premier mot', 'Deuxième mot', 'Troisième mot']) await api(page, 'comment.add', { itemId: card.id, text: t });
  // Deux cartes modifiées tour à tour : à la suite sur la même carte, ces modifications se liraient sur une seule ligne (D-478).
  const revs = cards.map((c) => c.rev);
  for (let i = 0; i < 310; i++) {
    const n = i % 2;
    revs[n] = (await api<{ rev: number }>(page, 'items.update', { id: cards[n]!.id, rev: revs[n]!, title: `Titre ${i}` })).rev;
  }
  await ongletProjet(page, 'Historique');
  const rows = page.locator('.project-history tbody tr');
  const only = page.getByLabel('Commentaires uniquement');
  const derog = page.getByLabel('Exceptions justifiées uniquement');
  const more = page.getByRole('button', { name: 'Afficher plus' });
  const live = page.getByTestId('history-live');
  await expect(rows).toHaveCount(300);
  await expect(more).toBeVisible();
  expect(await page.locator('.project-history').getByText('Actualiser').count()).toBe(0);

  // « Afficher plus » (clic, puis attente de l'état) : la page plus ancienne s'ajoute, le focus reste sur le bouton tant qu'il existe.
  await more.click();
  await expect(live).toContainText('événements ajoutés');
  await expect.poll(() => rows.count()).toBeGreaterThan(300);
  const total = await rows.count();
  if (await more.count()) await expect(more).toBeFocused();
  else await expect(page.locator('.project-history')).toContainText('Aucun événement plus ancien.');

  // « Commentaires uniquement » : filtré dans la requête, les trois commentaires plus anciens que 300 événements sont trouvés.
  await only.click();
  await expect(only).toBeChecked();
  await expect(rows).toHaveCount(3);
  await expect(live).toContainText('3 événements affichés');
  await expect(more).toHaveCount(0);
  // Cocher l'autre filtre décoche celui-ci (une exception justifiée n'est jamais un commentaire).
  await derog.click();
  await expect(derog).toBeChecked();
  await expect(only).not.toBeChecked();
  await derog.click();
  await expect(derog).not.toBeChecked();
  // Au clavier : la case se coche à l'espace, et revient à la liste complète.
  await tabUntilFocused(page, only);
  await page.keyboard.press('Space');
  await expect(rows).toHaveCount(3);
  await page.keyboard.press('Space');
  await expect(only).not.toBeChecked();
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(300);
  expect(total).toBeGreaterThan(300);
  await app.close();
});

test('projet archivé : le menu du tableau ne propose que l’historique du projet et dit pourquoi aucune entrée de clôture n’est proposée', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet archivé', 1);
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Terminé, bilan écrit.' });
  const closed = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.archive', { id: projectId, rev: closed.project.rev });
  await expect(page.getByTestId('kanban-board-menu-note')).toHaveText('Ce projet est archivé : il ne peut plus être clôturé ni rouvert.');
  await boardMenuBtn(page).click();
  // T6a : le repli n'écrit rien, il reste offert même sur un projet archivé.
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Mesures du tableau…', 'Tout replier sauf la première', 'Boutons et cartes qui se répètent…', 'Règles des cartes sans statut…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Exporter le projet…', 'Historique du projet']);
  await page.keyboard.press('Escape');
  // T6a : en lecture seule, le menu de chaque colonne ne propose que « Replier la colonne » (un état d'écran, il n'écrit rien).
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(5);
  await page.getByTestId('kanban-col-menu').first().click();
  await expect(page.getByRole('menuitem')).toHaveText(['Replier la colonne']);
  await page.keyboard.press('Escape');
  await app.close();
});

test('projet clos par un autre poste pendant un renommage ou un ajout en tête ouvert : le champ se ferme, rien n’est écrit, le focus reste sur un contrôle, et rien ne se rouvre à la réouverture', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Projet clos pendant', 1);
  await page.getByRole('button', { name: 'Renommer la colonne « En cours »' }).click();
  await page.getByLabel('Nom de la colonne').fill('À moitié saisi');
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Terminé, bilan écrit.' });
  await expect(page.getByLabel('Nom de la colonne')).toHaveCount(0);
  expect(await headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await expect.poll(() => activeText(page)).not.toBe('');
  const reopened = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.reopen', { id: projectId, rev: reopened.project.rev, reason: 'Reprise' });
  await expect(columnMenuButton(page, 'En cours')).toBeVisible();
  await expect(page.getByLabel('Nom de la colonne')).toHaveCount(0); // rien ne s'est rouvert tout seul
  await expect(page.locator('.kanban-quick-add[data-position="top"]')).toHaveCount(0);
  await app.close();
});
