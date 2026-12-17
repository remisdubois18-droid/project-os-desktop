/**
 * T4b — « Archiver la colonne » (D-87 : remplace « Retirer »), à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42). Une
 * colonne archivée quitte le tableau avec ses cartes, les trois autres vues, et les rappels du tableau ; elle garde son nom, sa place
 * et sa limite ; elle se restaure depuis « Éléments archivés » avec ses cartes. La dernière colonne visible et la colonne des cartes
 * nouvelles ne s'archivent pas ; les 30 colonnes comptent les archivées. Les boutons se **cliquent** puis on attend l'état (jamais
 * `check()` ni `uncheck()`). Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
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

test('archiver une colonne au clavier : elle quitte le tableau avec ses cartes, le focus passe au menu de la colonne voisine, la restaurer ramène tout à sa place', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Archives des colonnes', 6);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  for (const [itemRef, column] of [['C-2', doing], ['C-3', doing], ['C-4', done]] as const) {
    const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
    await api(page, 'board.placeCard', { itemId: items.find((i) => i.ref === itemRef)!.id, viewKey: 'kanban', columnId: column });
  }
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: doing, limit: 3 });
  await expect(col(page, doing).locator('.kanban-card')).toHaveCount(2);

  // Le menu de la colonne offre « Archiver la colonne » (jamais « Retirer ») ; la colonne des cartes nouvelles n'en a pas.
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver la colonne' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await colMenu(page, doing).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Retirer' })).toHaveCount(0);
  await shot(page, 't4-menu-colonne-archiver');
  const entry = page.getByRole('menuitem', { name: 'Archiver la colonne' });
  await entry.focus();
  await page.keyboard.press('Enter');

  // La colonne et ses cartes quittent le tableau ; le focus passe à un contrôle visible (menu de la colonne voisine).
  await expect(col(page, doing)).toHaveCount(0);
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  await expect(page.locator('.kanban-card[data-item-ref="C-2"], .kanban-card[data-item-ref="C-3"]')).toHaveCount(0);
  await expect(live(page)).toContainText('Colonne « En cours » archivée.');
  await expect(colMenu(page, done)).toBeFocused();
  // Rien n'est supprimé : le nom, la place, la limite et les rangements restent dans le tableau (board.get).
  const state = await api<{ columns: { id: string; label: string }[]; placements: { itemId: string }[]; limits: { columnKey: string; limit: number }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  expect(state.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Fait']);
  expect(state.limits).toEqual([{ columnKey: doing, limit: 3 }]);
  expect(state.placements).toHaveLength(3);

  // Les trois autres vues ne montrent pas ses cartes ; la mention les compte ; les nombres du projet ne bougent pas.
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(4);
  await expect(page.locator('table.table tbody tr[data-item-ref="C-2"], table.table tbody tr[data-item-ref="C-3"]')).toHaveCount(0);
  await expect(page.getByTestId('view-archive-mention')).toContainText('2 éléments archivés masqués.');
  await expect(page.locator('.project-meta').getByText('6 éléments', { exact: true })).toBeVisible();
  await shot(page, 't4-colonne-archivee-liste');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-chip', { hasText: 'Carte 2' })).toHaveCount(0);
  await expect(page.getByTestId('view-archive-mention')).toContainText('2 éléments archivés masqués.');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.view.timeline').getByText('Carte 2')).toHaveCount(0);
  await expect(page.getByTestId('view-archive-mention')).toContainText('2 éléments archivés masqués.');

  // Le panneau « Éléments archivés » liste la colonne (nom, 2 cartes, qui) ; « Restaurer » la remet à sa place avec ses cartes.
  await ongletProjet(page, 'Kanban', { exact: true });
  const dialog = await openPanel(page, 1);
  await expect(dialog.getByTestId('archive-columns')).toContainText('En cours');
  await expect(dialog.getByTestId('archive-columns')).toContainText('2 cartes');
  await expect(dialog.getByTestId('archive-columns')).toContainText('Archivée par Camille');
  await shot(page, 't4-panneau-colonne-archivee');
  await dialog.getByRole('button', { name: 'Restaurer la colonne « En cours »' }).click();
  await expect(dialog.getByTestId('archive-columns')).toHaveCount(0);
  await expect(dialog.getByTestId('archive-heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await expect(col(page, doing).locator('.kanban-card .ref')).toHaveText(['C-2', 'C-3']);
  await expect(page.locator('.kanban-col').nth(1)).toHaveAttribute('data-column-id', doing);
  await expect(col(page, doing).locator('.kanban-col-header .count')).toHaveText(/2 cartes sur 3/);
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref="C-2"]')).toHaveCount(1);
  await expect(page.getByTestId('view-archive-mention')).toHaveCount(0);
  await app.close();
});

test('la dernière colonne visible et la colonne des cartes nouvelles ne s’archivent pas ; la fenêtre « Colonnes » archive (plus de « Retirer ») ; les colonnes archivées comptent dans les 30', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Limites des colonnes', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');

  // Fenêtre « Colonnes » : un bouton « Archiver la colonne » par ligne, la première inactive avec sa raison ; aucun « Retirer ».
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Colonnes…', exact: true }).click();
  const win = page.getByRole('dialog', { name: 'Colonnes du tableau' });
  await expect(win.getByRole('button', { name: /^Retirer/ })).toHaveCount(0);
  await expect(win.getByRole('button', { name: 'Archiver la colonne « À faire »' })).toBeDisabled();
  await expect(win.getByRole('button', { name: 'Archiver la colonne « À faire »' })).toHaveAccessibleDescription('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
  await shot(page, 't4-fenetre-colonnes-archiver');
  await win.getByRole('button', { name: 'Archiver la colonne « En cours »' }).click();
  await expect(win.getByTestId('kanban-archive-notice')).toContainText('Colonne « En cours » archivée.');
  await expect(win.getByRole('button', { name: 'Archiver la colonne « En cours »' })).toHaveCount(0);
  await expect(win.getByRole('button', { name: 'Archiver la colonne « Fait »' })).toBeEnabled();
  await win.getByRole('button', { name: 'Archiver la colonne « Fait »' }).click();
  // Il reste « À faire » seule : plus aucune colonne ne s'archive (phrase dite par l'API), l'écran n'offre rien.
  await expect(page.locator('.kanban-col')).toHaveCount(1);
  await expect(win.getByRole('button', { name: 'Archiver la colonne « À faire »' })).toBeDisabled();
  await expect(win.getByRole('button', { name: 'Archiver la colonne « À faire »' })).toHaveAccessibleDescription('Gardez au moins une colonne visible.');
  await win.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.getByRole('dialog', { name: 'Colonnes du tableau' })).toHaveCount(0);
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver la colonne' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const refused = await page.evaluate(
    async ({ projectId, id }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('board.archiveColumn' as never, { projectId, viewKey: 'kanban', id } as never);
      return r.ok ? null : r.error.message;
    },
    { projectId, id: todo },
  );
  expect(refused).toBe('Gardez au moins une colonne visible.');

  // 30 colonnes : les archivées comptent ; la phrase le dit.
  for (let i = 0; i < 27; i++) await api(page, 'board.createColumn', { projectId, viewKey: 'kanban', label: `Colonne ${i + 4}`, rank: `zzz${String(i).padStart(3, '0')}` });
  const full = await page.evaluate(
    async ({ projectId }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('board.createColumn' as never, { projectId, viewKey: 'kanban', label: 'Trente et une', rank: 'zzzzzz' } as never);
      return r.ok ? null : r.error.message;
    },
    { projectId },
  );
  expect(full).toBe('Un tableau compte 30 colonnes au plus. Les colonnes archivées comptent.');
  // Restaurer ne dépasse jamais le plafond : les deux colonnes archivées reviennent.
  const dialog = await openPanel(page, 2);
  await dialog.getByRole('button', { name: 'Restaurer la colonne « En cours »' }).click();
  await expect(dialog.getByTestId('archive-columns').getByRole('listitem')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Restaurer la colonne « Fait »' }).click();
  await expect(dialog.getByTestId('archive-columns')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.kanban-col')).toHaveCount(30);
  void doing;
  void done;
  await app.close();
});
