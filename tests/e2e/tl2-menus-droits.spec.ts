/**
 * TL2 — essais d'accès des menus du tableau et de la colonne, sur l'application réelle en espace d'équipe. Aucune entrée de menu
 * n'appelle une méthode refusée au compte : le droit est lu sans trace (`permissionFor`) avant d'afficher l'entrée, et le Journal
 * ne contient **aucun refus** après avoir ouvert chaque menu et fait le geste complet de chaque entrée permise.
 * Comptes : « Lise » lit seulement ; « Dana » crée des cartes et renomme les colonnes mais **ne peut pas réordonner** ; « Eve »
 * crée, réordonne, range et renomme. Un refus témoin, provoqué exprès, prouve que les refus seraient bien inscrits.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { api, boardMenuButton, column, columnMenuButton, headers, refsIn } from './helpers/tl2-menus';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

const WS = { kind: 'workspace' } as const;
const read = (group: string) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const cap = (method: string) => ({ grant: { kind: 'capability', method }, scope: WS });

test('comptes limités : entrées de menu absentes sans le droit, gestes complets sans aucun refus inscrit au Journal', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();

  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const cards: { id: string }[] = [];
  for (const t of ['Une', 'Deux']) cards.push(await api<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: t }));
  await api(page, 'comment.add', { itemId: cards[0]!.id, text: 'Mot lisible' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const accounts: Record<string, string> = {};
  const roles: Record<string, unknown[]> = {
    Lise: [read('projects'), read('items')],
    Dana: [read('projects'), read('items'), cap('items.create'), cap('board.updateColumn')],
    Eve: [read('projects'), read('items'), cap('items.create'), cap('items.reorder'), cap('board.placeCard'), cap('board.updateColumn')],
  };
  for (const [name, permissions] of Object.entries(roles)) {
    const account = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
    await api(page, 'access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    accounts[name] = account.id;
  }
  // Bob : responsable du projet — étiquettes, historique, clôture ; gestes complets sans refus.
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const bobRole = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable d’Alpha', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: bobRole.id, scope: { kind: 'project', projectId: alpha.id } });
  accounts.Bob = bob.id;
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  const openBoard = async (name: string) => {
    await api(page, 'access.selectAccount', { accountId: accounts[name] });
    await expect(page.getByTestId('current-account')).toContainText(name);
    await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
    await ongletProjet(page, 'Kanban', { exact: true });
    await expect(page.locator('.kanban-col')).toHaveCount(5);
  };

  // Lise : lecture seule, aucun menu de colonne, aucun titre cliquable ; le menu du tableau ne porte que l'historique du projet.
  await openBoard('Lise');
  await boardMenuButton(page).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Tout replier sauf la première', 'Modèles de carte…', 'Automatisations…', 'Règles automatiques…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Historique du projet']);
  await page.keyboard.press('Escape');
  // T6a : en lecture seule, le menu de chaque colonne ne propose que « Replier la colonne » (un état d'écran, il n'écrit rien).
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(5);
  await page.getByTestId('kanban-col-menu').first().click();
  await expect(page.getByRole('menuitem')).toHaveText(['Replier la colonne']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('kanban-col-title')).toHaveCount(0);
  expect(await headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);

  // Lise ouvre l'historique du projet : son compte ne le lit pas, l'écran le dit et n'appelle rien (aucun refus au Journal).
  await boardMenuButton(page).click();
  await page.getByRole('menuitem', { name: 'Historique du projet' }).click();
  await expect(page.getByTestId('history-unreadable')).toHaveText('Votre compte ne lit pas l’historique de ce projet.');
  await ongletProjet(page, 'Kanban', { exact: true });

  // Dana : crée sans pouvoir réordonner — « Ajouter une carte en haut » absent ; renommer présent, geste complet.
  await openBoard('Dana');
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(5);
  await columnMenuButton(page, 'À faire').click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Renommer la colonne', 'Replier la colonne']);
  await page.getByRole('menuitem', { name: 'Renommer la colonne' }).click();
  await page.getByLabel('Nom de la colonne').fill('Plan');
  await page.getByLabel('Nom de la colonne').press('Enter');
  await expect.poll(() => headers(page)).toEqual(['Plan', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await columnMenuButton(page, 'En cours').click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Renommer la colonne', 'Replier la colonne']); // placer n'est pas permis non plus
  await page.keyboard.press('Escape');
  // L'ajout en bas reste ouvert comme avant.
  await expect(column(page, 'Plan').getByRole('button', { name: '+ Ajouter une carte' })).toBeVisible();

  // Dana : ni étiquettes ni clôture (aucun droit), l'historique reste.
  await boardMenuButton(page).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Tout replier sauf la première', 'Choisir des cartes', 'Modèles de carte…', 'Automatisations…', 'Règles automatiques…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Historique du projet']);
  await page.keyboard.press('Escape');

  // Bob : le menu complet, la fenêtre d'étiquettes sans carte, l'historique, la fenêtre de clôture ouverte puis annulée.
  await openBoard('Bob');
  await boardMenuButton(page).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Colonnes…', 'Tout replier sauf la première', 'Étiquettes…', 'Choisir des cartes', 'Modèles de carte…', 'Automatisations…', 'Règles automatiques…', 'Éléments archivés (0)…', 'Imprimer en colonnes…', 'Historique du projet', 'Clôturer le projet…']);
  await page.getByRole('menuitem', { name: 'Étiquettes…' }).click();
  await expect(page.getByRole('dialog', { name: 'Étiquettes du projet' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).first().click();
  await boardMenuButton(page).click();
  await page.getByRole('menuitem', { name: 'Historique du projet' }).click();
  await expect(page.getByRole('tab', { name: 'Historique' })).toHaveAttribute('aria-selected', 'true');
  await ongletProjet(page, 'Kanban', { exact: true });
  await boardMenuButton(page).click();
  await page.getByRole('menuitem', { name: 'Clôturer le projet…' }).click();
  await expect(page.getByRole('dialog', { name: 'Clôturer le projet' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await expect(boardMenuButton(page)).toBeFocused();

  // Eve : crée, réordonne, range — « Ajouter une carte en haut » dans la première colonne et dans une autre, gestes complets.
  await openBoard('Eve');
  await chooseAndAddTop('Plan', 'Haute');
  await expect.poll(() => refsIn(page, 'Plan')).toEqual(['A-3', 'A-1', 'A-2']);
  await chooseAndAddTop('En cours', 'Ailleurs');
  await expect.poll(() => refsIn(page, 'En cours')).toEqual(['A-4']);
  await chooseAndAddTop('En cours', 'Encore');
  await expect.poll(() => refsIn(page, 'En cours')).toEqual(['A-5', 'A-4']);

  async function chooseAndAddTop(columnName: string, title: string) {
    await columnMenuButton(page, columnName).click();
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Renommer la colonne', 'Ajouter une carte en haut', 'Replier la colonne']);
    await page.getByRole('menuitem', { name: 'Ajouter une carte en haut' }).click();
    const field = page.locator('.kanban-quick-add[data-position="top"]').getByLabel('Titre de la carte');
    await field.fill(title);
    await field.press('Enter');
    await expect(page.locator('.kanban-card', { hasText: title })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.kanban-quick-add[data-position="top"]')).toHaveCount(0);
  }

  // Refus témoin, provoqué exprès par Lise : prouve que les refus sont bien inscrits pendant ce parcours.
  await api(page, 'access.selectAccount', { accountId: accounts.Lise });
  await expect(api(page, 'board.updateColumn', { projectId: alpha.id, id: '00000000-0000-4000-8000-000000000000', label: 'Témoin' })).rejects.toThrow();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = [...new Set(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId))];
  expect(denials).toEqual(['board.updateColumn']);
  expect(boardMenuButton).toBeDefined();
  await app.close();
});
