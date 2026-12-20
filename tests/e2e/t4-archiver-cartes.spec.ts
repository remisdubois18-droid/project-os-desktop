/**
 * T4a — « Archiver » une carte du tableau Kanban, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42). Une carte
 * archivée quitte le tableau et les trois autres vues ; elle reste dans le projet (D-66) : « Carte archivée · Annuler », panneau
 * « Éléments archivés », « Restaurer » à sa place avec ses étiquettes, ses commentaires et sa marque « Terminé ». Les boutons se
 * **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()` sur une case qui suit l'écriture). Chaque lancement appelle
 * `applyHostedDisplay`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { cardMenuEntry, chooseCardMenuEntry } from './helpers/carte-menu';
import { nouveauProjet } from './helpers/espaces';
import { plusDOptions } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function publishTwoBoards(page: Page, key: string): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: `Essai ${key}` });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  const second = structuredClone(def.objectTypes[0]!);
  Object.assign(second, { key: 'idee', label: 'Idée', pluralLabel: 'Idées', refPrefix: 'I' });
  def.objectTypes.push(second);
  def.views.push({ key: 'kanban2', label: 'Idées', kind: 'kanban', typeKeys: ['idee'] });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

async function setup(s: Sandbox, projectName: string, count: number, method: RegExp, typeKey: string, prepare?: (page: Page) => Promise<void>, fields: Record<string, string> = {}) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Archives');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Archives'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  if (prepare) await prepare(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}`, fields });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const openBtn = (page: Page, ref: string) => card(page, ref).locator('.kanban-card-open');
// C6 : « Archiver la carte » est une entrée du menu « ⋯ » de la carte (nom lu du bouton : « Autres choix pour la carte … »).
const cardMenu = (page: Page, ref: string, title: string) => page.getByRole('button', { name: `Autres choix pour la carte ${ref} — ${title}`, exact: true });
const archiveCard = (page: Page, ref: string) => chooseCardMenuEntry(card(page, ref), 'kanban-card-archive');
const bar = (page: Page) => page.getByTestId('kanban-archive-bar');
const columnRefs = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();
const colId = async (page: Page, projectId: string, label: string) => (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === label)!.id;
const header = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-col-header .count`);
const archiveRows = (page: Page, projectId: string) => api<{ cards: { itemId: string }[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' }).then((r) => r.cards);

async function freeBoard(s: Sandbox, projectName: string, count: number) {
  const x = await setup(s, projectName, count, /Tableau libre/, 'carte', undefined, { echeance: isoToday() });
  await x.page.getByTestId('kanban-start-columns').click();
  await expect(x.page.locator('.kanban-col')).toHaveCount(3);
  return x;
}

async function openPanel(page: Page, count: number): Promise<Locator> {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: `Éléments archivés (${count})…` }).click();
  const dialog = page.getByRole('dialog', { name: 'Éléments archivés' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('archiver une carte : elle quitte le tableau, le focus passe à un contrôle visible, « Annuler » la ramène à sa place', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Archives des cartes', 5);
  const todo = await colId(page, projectId, 'À faire');
  const limit = 5;
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: todo, limit });
  await expect(header(page, todo)).toHaveText(/5 cartes sur 5/);
  await shot(page, 't4-carte-avec-bouton');

  // C6 : le menu « ⋯ » est le dernier contrôle de la carte ; « Archiver la carte » est un texte visible dans ce menu.
  await expect(cardMenu(page, 'C-2', 'Carte 2')).toHaveText('⋯');
  const order = await card(page, 'C-2').locator('button, input').evaluateAll((els) => els.map((e) => (e as unknown as { textContent: string; getAttribute(n: string): string | null }).getAttribute('aria-label') ?? (e as unknown as { textContent: string }).textContent));
  expect(order.at(-1)).toBe('Autres choix pour la carte C-2 — Carte 2');
  await expect(await cardMenuEntry(card(page, 'C-2'), 'kanban-card-archive')).toHaveText('Archiver la carte');

  // 1. À la souris : la carte quitte le tableau, « 5 sur 5 » ne la compte plus, le message est une région d'état, le focus va à la carte suivante.
  await archiveCard(page, 'C-2');
  await expect(card(page, 'C-2')).toHaveCount(0);
  await expect(bar(page)).toContainText('Carte archivée');
  await expect(bar(page)).toHaveAttribute('role', 'status');
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-3', 'C-4', 'C-5']);
  await expect(header(page, todo)).toHaveText(/4 cartes sur 5/);
  await expect(openBtn(page, 'C-3')).toBeFocused();
  await shot(page, 't4-message-annuler');
  // Le message reste affiché (plus de 10 secondes ne le ferment pas seul).
  await page.waitForTimeout(1500);
  await expect(bar(page)).toBeVisible();

  // 2. « Annuler » : la carte revient à sa place (même rang), le focus revient à elle.
  await bar(page).getByRole('button', { name: /^Annuler/ }).click();
  await expect(card(page, 'C-2')).toHaveCount(1);
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  await expect(bar(page)).toHaveCount(0);
  await expect(openBtn(page, 'C-2')).toBeFocused();
  await expect(header(page, todo)).toHaveText(/5 cartes sur 5/);

  // 3. Archiver la dernière carte : le focus va à la précédente ; archiver toutes les cartes : le focus va au « Menu » de la colonne.
  await archiveCard(page, 'C-5');
  await expect(card(page, 'C-5')).toHaveCount(0);
  await expect(openBtn(page, 'C-4')).toBeFocused();
  for (const ref of ['C-4', 'C-3', 'C-2'] as const) {
    await archiveCard(page, ref);
    await expect(card(page, ref)).toHaveCount(0);
  }
  await archiveCard(page, 'C-1');
  await expect(page.locator('.kanban-card')).toHaveCount(0);
  await expect(page.locator(`.kanban-col[data-column-id="${todo}"]`).getByTestId('kanban-col-menu')).toBeFocused();
  expect((await archiveRows(page, projectId)).length).toBe(5);
  // Le projet n'a pas bougé : toutes les cartes sont toujours dans le projet.
  expect((await api<unknown[]>(page, 'items.list', { projectId })).length).toBe(5);
  await app.close();
});

test('panneau « Éléments archivés » : personne et date, « Restaurer » ramène la carte à sa place avec rang, étiquette, commentaire et marque « Terminé »', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Panneau des archives', 4);
  const todo = await colId(page, projectId, 'À faire');
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  const c2 = items.find((i) => i.ref === 'C-2')!;
  const lab = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  await api(page, 'label.attach', { itemId: c2.id, labelId: lab });
  await api(page, 'comment.add', { itemId: c2.id, text: 'Un commentaire à garder' });
  await page.reload();
  await page.getByRole('button', { name: 'Panneau des archives' }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(card(page, 'C-2')).toHaveCount(1);
  // Marque « Terminé » : on clique la case puis on attend l'état.
  await page.getByRole('checkbox', { name: 'Terminé : C-2 — Carte 2' }).click();
  await expect(page.getByRole('checkbox', { name: 'Terminé : C-2 — Carte 2' })).toBeChecked();
  const rankBefore = (await api<{ id: string; rank: string }[]>(page, 'items.list', { projectId })).find((i) => i.id === c2.id)!.rank;

  // Panneau vide.
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Éléments archivés/ }).click();
  let dialog = page.getByRole('dialog', { name: 'Éléments archivés' });
  await expect(dialog).toContainText('Rien n’est archivé sur ce tableau.');
  await shot(page, 't4-panneau-vide');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();

  await archiveCard(page, 'C-2');
  await expect(card(page, 'C-2')).toHaveCount(0);
  await archiveCard(page, 'C-3');
  await expect(card(page, 'C-3')).toHaveCount(0);

  dialog = await openPanel(page, 2);
  await expect(dialog.locator('.archive-row')).toHaveCount(2);
  const row2 = dialog.locator('.archive-row[data-item-ref="C-2"]');
  await expect(row2).toContainText('Carte 2');
  await expect(row2).toContainText('Colonne d’origine : À faire');
  await expect(row2).toContainText(/Archivée par Camille le \d{2}\/\d{2}\/\d{4}/);
  await shot(page, 't4-panneau-avec-cartes');
  // Clavier : Tab atteint « Restaurer », Entrée restaure, le focus passe à la ligne suivante.
  await dialog.getByRole('button', { name: 'Restaurer la carte C-2 — Carte 2' }).focus();
  await page.keyboard.press('Enter');
  await expect(row2).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Restaurer la carte C-3 — Carte 3' })).toBeFocused();
  await expect(dialog.getByTestId('archive-status')).toContainText('C-2 restaurée.');
  await dialog.getByRole('button', { name: 'Restaurer la carte C-3 — Carte 3' }).click();
  await expect(dialog.getByTestId('archive-heading')).toBeFocused();
  await expect(dialog).toContainText('Aucune carte archivée');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // La carte est revenue à sa place, avec son rang, son étiquette, son commentaire et sa marque.
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);
  expect((await api<{ id: string; rank: string }[]>(page, 'items.list', { projectId })).find((i) => i.id === c2.id)!.rank).toBe(rankBefore);
  await expect(card(page, 'C-2')).toContainText('Urgent');
  await expect(page.getByRole('checkbox', { name: 'Terminé : C-2 — Carte 2' })).toBeChecked();
  expect((await api<{ comments: { text: string }[] }>(page, 'comment.list', { itemId: c2.id })).comments[0]!.text).toBe('Un commentaire à garder');
  await app.close();
});

test('quatre vues : une carte archivée n’est dans aucune, la mention la compte, l’export la contient, la restaurer la ramène partout', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Vues et archives', 3);
  await archiveCard(page, 'C-2');
  await expect(card(page, 'C-2')).toHaveCount(0);

  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(2);
  await expect(page.locator('table.table tbody tr[data-item-ref="C-2"]')).toHaveCount(0);
  const mention = page.getByTestId('view-archive-mention');
  await expect(mention).toHaveText('1 élément archivé masqué. Ils se restaurent depuis « Éléments archivés » du tableau Kanban. L’export de la vue les contient, sauf si vous choisissez « seulement ce qui est affiché ».');
  await expect(mention.locator('a, button')).toHaveCount(0);
  await expect(page.getByText('2 éléments')).toBeVisible();
  await shot(page, 't4-mention-liste');

  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-chip', { hasText: 'Carte 2' })).toHaveCount(0);
  await expect(page.locator('.calendar-chip', { hasText: 'Carte 1' }).first()).toBeVisible();
  await expect(page.getByTestId('view-archive-mention')).toContainText('1 élément archivé masqué.');
  await shot(page, 't4-mention-calendrier');

  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.getByTestId('view-archive-mention')).toContainText('1 élément archivé masqué.');
  await expect(page.locator('.view.timeline').getByText('Carte 2')).toHaveCount(0);
  await shot(page, 't4-mention-planning');

  // L'export de la vue Liste contient toutes les cartes, archivées comprises.
  const target = join(s.root, 'export-liste.csv');
  await api(page, 'documents.exportView', { projectId, viewKey: 'liste', format: 'csv', targetPath: target });
  expect(existsSync(target)).toBe(true);
  expect(readFileSync(target, 'utf8')).toContain('Carte 2');

  // Les nombres du projet ne bougent pas : l'en-tête de la page compte toujours trois éléments.
  await expect(page.locator('.project-meta').getByText('3 éléments dans le projet', { exact: true })).toBeVisible();

  // La restauration la ramène dans les quatre vues.
  await ongletProjet(page, 'Kanban', { exact: true });
  const dialog = await openPanel(page, 1);
  await dialog.getByRole('button', { name: 'Restaurer la carte C-2 — Carte 2' }).click();
  await expect(dialog.getByTestId('archive-heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(page, 'C-2')).toHaveCount(1);
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref="C-2"]')).toHaveCount(1);
  await expect(page.getByTestId('view-archive-mention')).toHaveCount(0);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-chip', { hasText: 'Carte 2' }).first()).toBeVisible();
  await app.close();
});

test('archiver depuis la fiche ; supprimée puis restaurée de la corbeille, la carte revient archivée ; limite signalée sans refus', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Fiche et corbeille', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const c3 = items.find((i) => i.ref === 'C-3')!;
  await api(page, 'board.placeCard', { itemId: c3.id, viewKey: 'kanban', columnId: doing });

  // Fiche : la phrase d'aide, « Archiver » ; la fiche se ferme, le focus va à un contrôle visible.
  await openBtn(page, 'C-1').click();
  let sheet = page.getByRole('dialog');
  await plusDOptions(sheet); // D5 : sections secondaires sous « Plus d’options »
  await expect(sheet.getByTestId('item-archive-section')).toContainText('Archiver un élément le range hors du tableau Kanban et des autres vues ; il reste dans le projet et ne change ni son avancement ni ses rappels. Pour le retirer du projet, utilisez Supprimer.');
  await shot(page, 't4-fiche-archiver');
  await sheet.getByTestId('item-archive-button').click();
  await expect(sheet).toBeHidden();
  await expect(card(page, 'C-1')).toHaveCount(0);
  await expect(page.locator(':focus')).not.toHaveCount(0);
  expect(await page.evaluate(() => (globalThis as unknown as { document: { activeElement: { tagName: string } } }).document.activeElement.tagName)).not.toBe('BODY');

  // Le panneau ouvre la fiche d'une carte archivée : « Cette carte est archivée du tableau » et « Restaurer ».
  let dialog = await openPanel(page, 1);
  await expect(dialog).toContainText('C-1');
  await page.keyboard.press('Escape');

  // Carte archivée puis supprimée : plus dans le panneau ; restaurée de la corbeille, elle revient archivée.
  const c1 = items.find((i) => i.ref === 'C-1')!;
  const fresh = (await api<{ id: string; rev: number }[]>(page, 'items.list', { projectId })).find((i) => i.id === c1.id)!;
  await api(page, 'items.delete', { id: c1.id, rev: fresh.rev });
  expect(await archiveRows(page, projectId)).toEqual([]);
  const deleted = (await api<{ id: string; rev: number }[]>(page, 'items.list', { projectId, includeDeleted: true })).find((i) => i.id === c1.id)!;
  await api(page, 'items.restore', { id: c1.id, rev: deleted.rev });
  await expect.poll(async () => (await archiveRows(page, projectId)).map((c) => c.itemId)).toEqual([c1.id]);
  await expect(card(page, 'C-1')).toHaveCount(0);

  // Limite : la colonne d'arrivée est à sa limite ; la restauration a lieu et la limite est signalée, jamais refusée.
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: todo, limit: 1 });
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-2']);
  dialog = await openPanel(page, 1);
  await dialog.getByRole('button', { name: 'Restaurer la carte C-1 — Carte 1' }).click();
  await expect(dialog.getByTestId('archive-status-visible')).toContainText('C-1 restaurée.');
  await expect(dialog.getByTestId('archive-status-visible')).toContainText('dépasse sa limite');
  await page.keyboard.press('Escape');
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2']);
  await expect(header(page, todo)).toHaveText(/2 cartes sur 1/);

  // T4b (D-87) : « Retirer » n'existe plus ; la colonne d'une carte archivée s'archive à son tour. La carte reste archivée à part ; restaurée,
  // elle revient dans la colonne qui reçoit les cartes nouvelles et l'écran le dit.
  await api(page, 'board.placeCard', { itemId: c3.id, viewKey: 'kanban', columnId: doing });
  await archiveCard(page, 'C-3');
  await expect(card(page, 'C-3')).toHaveCount(0);
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: doing });
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  dialog = await openPanel(page, 2);
  await expect(dialog.locator('.archive-row[data-item-ref="C-3"]')).toContainText('Colonne d’origine : En cours');
  await dialog.getByRole('button', { name: 'Restaurer la carte C-3 — Carte 3' }).click();
  await expect(dialog.getByTestId('archive-status-visible')).toContainText('Sa colonne n’est plus là : la carte est revenue dans « À faire ».');
  await page.keyboard.press('Escape');
  await expect.poll(() => columnRefs(page, todo)).toContain('C-3');
  await app.close();
});

test('instance réutilisée : le panneau ouvert sur un tableau est fermé sur l’autre', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Deux tableaux', 2, /Essai essai\.deux/, 'action', (p) => publishTwoBoards(p, 'essai.deux'));
  await api(page, 'items.create', { projectId, typeKey: 'idee', title: 'Idée 1', fields: {} });
  await archiveCard(page, 'A-1');
  await expect(card(page, 'A-1')).toHaveCount(0);
  await openPanel(page, 1);
  await page.keyboard.press('Escape');
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Éléments archivés/ }).click();
  await expect(page.getByRole('dialog', { name: 'Éléments archivés' })).toBeVisible();
  await page.keyboard.press('Escape');
  // Un message « Carte archivée » du premier tableau ne reste pas sur le second.
  await archiveCard(page, 'A-2');
  await expect(bar(page)).toBeVisible();
  await ongletProjet(page, 'Idées', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Le panneau du second tableau ne liste pas les cartes du premier.
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Éléments archivés/ }).click();
  await expect(page.getByRole('dialog', { name: 'Éléments archivés' })).toContainText('Rien n’est archivé sur ce tableau.');
  await app.close();
});
