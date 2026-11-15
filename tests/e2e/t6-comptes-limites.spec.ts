/**
 * T6b et T6c — comptes et états qui ne peuvent pas trier ni copier (UC-16, UC-37), modèle `t4-comptes-limites` : (1) compte à **lecture limitée** : `board.get` est
 * refusé, l'écran est en repli, **aucune entrée** de tri, de copie, de déplacement, d'insertion ni de repli ; `board.sortColumn` et `board.copyColumn` appelés directement sont
 * refusés **en entier** (phrase unique, sans titre ni nombre), rien n'est écrit, rien au Journal ; (2) compte à **écriture limitée à un objet** (il
 * lit la colonne) : une carte non écrivable dans la liste fait refuser tout le tri, rien n'est écrit ; (3) **projet clos** : le menu de la colonne
 * ne propose plus que « Replier la colonne ». Le cas « copie reçue » est prouvé au service (`t6-tri-api`) : la méthode refuse une copie partielle.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { applyHostedDisplay } from './helpers/kanban';

async function raw(page: Page, method: string, params: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      return (await b.invoke(method as never, params as never)) as never;
    },
    { method, params },
  );
}
async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  const r = await raw(page, method, params);
  if (!r.ok) throw new Error(r.error!.message);
  return r.data as T;
}
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name, exact: true });

async function setup(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Limites');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Limites'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  for (const title of ['Zèbre secret', 'Abeille secrète', 'Mouton secret']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} });
  const col = (await api<{ columns: { id: string }[] }>(page, 'board.createColumn', { projectId, viewKey: 'kanban', label: 'Colonne secrète', rank: '00000001V' })).columns[0]!;
  await api(page, 'board.createColumn', { projectId, viewKey: 'kanban', label: 'Autre colonne', rank: '00000002V' });
  const items = await api<{ id: string; title: string; rank?: string }[]>(page, 'items.list', { projectId });
  return { app, page, projectId, columnId: col.id, items };
}
const sortParams = (projectId: string, columnId: string, items: { id: string }[]) => ({ projectId, viewKey: 'kanban', columnId, criterion: 'title', cards: items.map((c, i) => ({ itemId: c.id, rank: `W${i}` })) });
const sortEvents = async (page: Page, projectId: string) => (await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 500 })).filter((e) => e.action === 'board.columnSorted' || e.action === 'reordered').length;

test('lecture limitée : repli sans colonne ni entrée ; board.sortColumn refusé en entier (phrase sans titre ni nombre), rien d’écrit, rien au Journal', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId, columnId, items } = await setup('Lecture limitée');
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture d’une carte',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await sortEvents(page, projectId);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Lecture limitée' }).click();
  await tab(page, 'Kanban').click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  // Aucune colonne ni entrée de colonne : tri, copie, déplacement, insertion, repli.
  await expect(page.getByTestId('kanban-col-menu')).toHaveCount(0);
  await expect(page.locator('.kanban-col .kanban-col-header [data-testid^="kanban-col-menu"]')).toHaveCount(0);
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    for (const name of [/Tout replier/, /Tout déplier/]) await expect(page.getByRole('menuitem', { name })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  const rights = await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId });
  expect(['granted', 'always']).not.toContain(rights.capabilities.find((c) => c.method === 'board.sortColumn')?.decision);
  // Appel direct : refusé en entier, phrase unique, sans titre ni nombre ni nom de colonne.
  const refused = await raw(page, 'board.sortColumn', sortParams(projectId, columnId, items));
  expect(refused.ok).toBe(false);
  expect(refused.error!.code).toBe('FORBIDDEN');
  expect(refused.error!.message).not.toMatch(/secret|Zèbre|Abeille|Mouton|\b3\b/);
  // La copie d'une colonne appelée directement est refusée de la même façon (phrase sans nom de colonne, ni titre, ni nombre).
  const copyRefused = await raw(page, 'board.copyColumn', { projectId, viewKey: 'kanban', sourceId: columnId, label: 'Copie secrète', rank: '00000009V' });
  expect(copyRefused.ok).toBe(false);
  expect(copyRefused.error!.code).toBe('FORBIDDEN');
  expect(copyRefused.error!.message).not.toMatch(/secret|Zèbre|Abeille|Mouton|\b3\b/);
  await api(page, 'access.selectAccount', { accountId: owner.id });
  expect(await sortEvents(page, projectId)).toBe(before);
  expect((await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 500 })).filter((e) => e.action === 'board.columnCopied')).toHaveLength(0);
  expect((await api<{ columns: unknown[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns).toHaveLength(2);
  await app.close();
});

test('écriture limitée à un objet : une carte non écrivable dans la liste fait refuser tout le tri, phrase dite, rien d’écrit', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId, columnId, items } = await setup('Écriture limitée');
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Écrit une carte',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      // Il peut trier (droit sur le projet) mais ne peut déplacer que la première carte : les autres refusent tout le tri, au service.
      { grant: { kind: 'capability', method: 'board.sortColumn' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.reorder' }, scope: { kind: 'object', objectId: items[0]!.id } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const ranksBefore = JSON.stringify((await api<{ id: string; rank?: string }[]>(page, 'items.list', { projectId })).map((i) => [i.id, i.rank]));
  const before = await sortEvents(page, projectId);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  const refused = await raw(page, 'board.sortColumn', sortParams(projectId, columnId, items));
  expect(refused.ok).toBe(false);
  expect(refused.error!.code).toBe('FORBIDDEN');
  expect(refused.error!.message).toBe('Vous ne pouvez pas modifier toutes les cartes de la colonne : rien n’a été trié.');
  await api(page, 'access.selectAccount', { accountId: owner.id });
  expect(await sortEvents(page, projectId)).toBe(before);
  expect(JSON.stringify((await api<{ id: string; rank?: string }[]>(page, 'items.list', { projectId })).map((i) => [i.id, i.rank]))).toBe(ranksBefore);
  await app.close();
});

test('projet clos : le menu de la colonne ne propose plus que « Replier la colonne » ; aucun tri', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId, columnId } = await setup('Projet clos');
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await tab(page, 'Kanban').click();
  const menu = page.locator(`.kanban-col[data-column-id="${columnId}"]`).getByTestId('kanban-col-menu');
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Trier…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Copier la colonne…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem')).toHaveCount(1);
  await expect(page.getByRole('menuitem', { name: 'Replier la colonne' })).toHaveCount(1);
  await app.close();
});
