/**
 * T4a — compte qui ne lit pas l'archive : il voit les cartes qu'il lit comme avant, archivées ou non (P7), aucun appel refusé, aucun
 * refus inscrit au Journal, aucune mention « archivée », ni bouton, ni panneau (tableau et autres vues). Ce qu'un compte à lecture
 * partielle de l'équipe reçoit sur son poste (aucune ligne d'archive, aucun événement) est prouvé par `t4-deux-postes`. Les cases se pilotent par clic puis attente de l'état. Essai écrit dans la même passe que le code (écart à la règle
 * « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { applyHostedDisplay } from './helpers/kanban';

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

const history = (page: Page) => api<{ seq: number; entityKind: string; action: string }[]>(page, 'history.list', { limit: 1000 });
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name, exact: true });

test('compte sans lecture de l’archive : cartes lues comme avant (archivées ou non), ni panneau, ni bouton, ni mention, aucun refus au Journal', async () => {
  test.setTimeout(300_000);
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
  await page.getByLabel('Nom du projet').fill('Lecture limitée');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Lecture limitée')!.id;
  for (const title of ['Carte A', 'Carte B', 'Carte C']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} });
  const items = await api<{ id: string; ref: string; title: string }[]>(page, 'items.list', { projectId });
  const secret = items.find((i) => i.title === 'Carte A')!;
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [secret.id] });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Mes cartes',
    // Lit le projet et ses éléments, mais ni l'archive ni la marque « Terminé » ni les étiquettes (droits d'un autre groupe).
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await history(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Lecture limitée' }).click();
  await expect(page.getByRole('tablist', { name: 'Rubriques du projet' })).toBeVisible();

  const rights = await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId });
  const decision = (m: string) => rights.capabilities.find((c) => c.method === m)?.decision;
  expect(['granted', 'always']).not.toContain(decision('board.getArchive'));
  expect(['granted', 'always']).not.toContain(decision('board.archiveCards'));

  for (const name of ['Kanban', 'Liste', 'Calendrier', 'Planning']) {
    await tab(page, name).click();
    await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
    // Aucune mention « archivée », aucun bouton « Archiver », aucun titre ni référence de la carte qu'il ne lit pas.
    await expect(page.getByTestId('view-archive-mention')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Archiver/ })).toHaveCount(0);
    const text = await page.locator('[data-view]').first().innerText();
    // Il voit les cartes qu'il lit déjà, archivées ou non (P7) : la carte A comprise, sans le mot « archivé ».
    if (name === 'Kanban' || name === 'Liste') expect(text).toContain('Carte A');
    expect(text.toLowerCase()).not.toContain('archivé');
    expect(text).not.toMatch(/élément archivé|éléments archivés/);
  }
  await tab(page, 'Kanban').click();
  // Menu du tableau : pas d'entrée « Éléments archivés ».
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: /Éléments archivés/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  const content = (h: { entityKind: string }[]) => h.filter((e) => !e.entityKind.startsWith('access')).length;
  expect(denials(after)).toBe(denials(before));
  expect(content(after)).toBe(content(before));
  // Le Journal du propriétaire garde l'archivage, sans titre.
  const events = after.filter((e) => e.action === 'board.cardArchived');
  expect(events).toHaveLength(1);
  expect(JSON.stringify(events)).not.toContain('Carte A');
  await app.close();
});

test('projet clos : le tableau est en lecture seule, plus d’« Archiver » ni de « Restaurer » ; l’archive se lit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Clos');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Clos'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet clos');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet clos')!.id;
  const card = (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} }))!;
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [card.id] });
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await tab(page, 'Kanban').click();
  await expect(page.getByRole('button', { name: /^Archiver/ })).toHaveCount(0);
  // L'archive se lit via la liste : la carte reste masquée et comptée par la mention.
  await tab(page, 'Liste').click();
  await expect(page.getByTestId('view-archive-mention')).toContainText('1 élément archivé masqué.');
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(0);
  await app.close();
});
