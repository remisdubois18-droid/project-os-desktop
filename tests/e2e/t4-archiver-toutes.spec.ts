/**
 * T4b — « Archiver toutes les cartes de cette colonne » et « Déplacer toutes les cartes », à la souris réelle et au clavier (UC-16
 * partiel, UC-37, UC-42). Une seule opération par geste, une ligne de Journal par carte ; la fenêtre de déplacement donne le focus au
 * choix de la colonne d'arrivée et le rend à l'entrée du menu à la fermeture ; la limite de la colonne d'arrivée est dite sans refus ;
 * « Annuler » restaure toutes les cartes à leur place ; aucun nombre du projet ne change (D-66). Les boutons se **cliquent** puis on
 * attend l'état. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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
const bar = (page: Page) => page.getByTestId('kanban-archive-bar');
const col = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"]`);
const colMenu = (page: Page, columnId: string) => col(page, columnId).getByTestId('kanban-col-menu');
const colId = async (page: Page, projectId: string, label: string) => (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === label)!.id;
const live = (page: Page) => page.getByTestId('kanban-live');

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


const refsIn = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();

test('déplacer toutes les cartes au clavier : focus sur le choix, limite dite sans refus, ordre d’avant à la fin, étape inchangée ; annuler la fenêtre n’écrit rien', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Tout déplacer', 5);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const items = await api<{ id: string; ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  for (const ref of ['C-4', 'C-5']) await api(page, 'board.placeCard', { itemId: items.find((i) => i.ref === ref)!.id, viewKey: 'kanban', columnId: doing });
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: doing, limit: 3 });
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3']);
  await expect.poll(() => refsIn(page, doing)).toEqual(['C-4', 'C-5']);
  const stateBefore = items.map((i) => [i.ref, i.state, i.rev]);

  // Annuler la fenêtre n'écrit rien et rend le focus au menu de la colonne.
  await colMenu(page, todo).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Archiver la colonne' })).toHaveCount(0); // la colonne des cartes nouvelles ne s'archive pas
  await page.getByRole('menuitem', { name: 'Déplacer toutes les cartes…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Déplacer les cartes de « À faire »' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Colonne d’arrivée')).toBeFocused();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(colMenu(page, todo)).toBeFocused();
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3']);

  // Déplacer : choisir « En cours » (limite 3, déjà 2) → la fenêtre le dit avant toute écriture, sans second écran.
  await colMenu(page, todo).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Déplacer toutes les cartes…' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Colonne d’arrivée')).toBeFocused();
  await dialog.getByLabel('Colonne d’arrivée').selectOption({ label: 'En cours' });
  await expect(dialog.getByTestId('move-all-limit')).toHaveText('« En cours » dépassera sa limite : 5 cartes sur 3. Les cartes seront déplacées quand même.');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await shot(page, 't4-deplacer-toutes');
  await dialog.getByTestId('move-all-confirm').click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => refsIn(page, doing)).toEqual(['C-4', 'C-5', 'C-1', 'C-2', 'C-3']);
  await expect.poll(() => refsIn(page, todo)).toEqual([]);
  await expect(page.locator(`.kanban-col[data-column-id="${doing}"] .kanban-col-header .count`)).toHaveText(/5 cartes sur 3/);
  await expect(colMenu(page, todo)).toBeFocused();
  await expect(live(page)).toContainText('3 cartes déplacées de « À faire » vers « En cours ».');
  // Étape, révision et nombres du projet : rien n'a changé.
  const after = await api<{ ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  expect(after.map((i) => [i.ref, i.state, i.rev])).toEqual(stateBefore);
  await expect(page.locator('.project-meta').getByText('5 éléments', { exact: true })).toBeVisible();
  // Une colonne vide n'offre ni « Déplacer toutes » ni « Archiver toutes ».
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Déplacer toutes les cartes…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Archiver toutes les cartes de cette colonne' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await app.close();
});

test('archiver toutes les cartes de la colonne : la confirmation dit le nombre, une seule opération, « Annuler » les ramène à leur place ; les autres vues et le panneau les montrent', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Tout archiver', 5);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  for (const ref of ['C-4', 'C-5']) await api(page, 'board.placeCard', { itemId: items.find((i) => i.ref === ref)!.id, viewKey: 'kanban', columnId: doing });
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3']);

  await colMenu(page, todo).click();
  await page.getByRole('menuitem', { name: 'Archiver toutes les cartes de cette colonne' }).click();
  const dialog = page.getByRole('dialog', { name: 'Archiver les cartes de « À faire »' });
  await expect(dialog.getByTestId('archive-all-ask')).toHaveText('Archiver les 3 cartes de « À faire » ? Vous pourrez les restaurer une à une.');
  await shot(page, 't4-archiver-toutes-confirmation');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(colMenu(page, todo)).toBeFocused();
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3']);

  await colMenu(page, todo).click();
  await page.getByRole('menuitem', { name: 'Archiver toutes les cartes de cette colonne' }).click();
  await dialog.getByTestId('archive-all-confirm').click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => refsIn(page, todo)).toEqual([]);
  await expect(bar(page)).toContainText('3 cartes archivées');
  await expect(bar(page)).toHaveAttribute('role', 'status');
  await expect(colMenu(page, todo)).toBeFocused();
  await shot(page, 't4-archiver-toutes-message');
  // Une ligne d'archive par carte ; le Journal : une ligne par carte, aucun titre.
  expect((await api<{ cards: unknown[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards).toHaveLength(3);
  const ev = (await api<{ action: string; data: { summary: string } }[]>(page, 'history.list', { projectId, limit: 100 })).filter((e) => e.action === 'board.cardArchived');
  expect(ev.map((e) => e.data.summary).sort()).toEqual(['C-1 archivée du tableau', 'C-2 archivée du tableau', 'C-3 archivée du tableau']);
  await expect(page.locator('.project-meta').getByText('5 éléments', { exact: true })).toBeVisible();

  // « Annuler » : les trois cartes reviennent à leur place d'avant (même colonne, même ordre), le focus revient à la première.
  await bar(page).getByRole('button', { name: /^Annuler l’archivage des 3 cartes/ }).click();
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3']);
  await expect(bar(page)).toHaveCount(0);
  await expect(openBtn(page, 'C-1')).toBeFocused();
  expect((await api<{ cards: unknown[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards).toHaveLength(0);

  // Archivées de nouveau : les autres vues ne les montrent pas ; le panneau les liste une à une.
  await colMenu(page, todo).click();
  await page.getByRole('menuitem', { name: 'Archiver toutes les cartes de cette colonne' }).click();
  await dialog.getByTestId('archive-all-confirm').click();
  await expect.poll(() => refsIn(page, todo)).toEqual([]);
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(2);
  await expect(page.getByTestId('view-archive-mention')).toContainText('3 éléments archivés masqués.');
  await ongletProjet(page, 'Kanban', { exact: true });
  const panel = await openPanel(page, 3);
  await expect(panel.locator('.archive-row[data-item-ref]')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await app.close();
});
