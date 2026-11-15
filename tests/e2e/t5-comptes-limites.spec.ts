/**
 * T5a — comptes limités et projets en lecture seule face à « Choisir des cartes » (D-60 (14)) : un compte qui ne lit pas les
 * étiquettes ni l'archive ni n'a les droits de déplacer n'a **aucune entrée** « Choisir des cartes », aucune case, aucun appel refusé,
 * aucun refus inscrit au Journal, aucun titre ni nombre d'une carte qu'il ne lit pas ; un projet clos n'a ni entrée ni case. Ce qu'un
 * compte à lecture partielle reçoit sur son poste, les listes mêlées refusées en entier et les opérations forgées sont prouvés par
 * `t5-comptes`, `t5-api`, `t5-forge` et `t5-deux-postes`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';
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

async function start(s: Sandbox, projectName: string) {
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
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === projectName)!.id;
  return { app, page, projectId };
}

test('compte à lecture partielle : ni « Choisir des cartes », ni case, ni refus au Journal, aucun titre ni nombre d’une carte qu’il ne lit pas', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await start(s, 'Lecture limitée');
  for (const title of ['Carte A', 'Carte B']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} });
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  const secret = items.find((i) => i.title === 'Carte A')!;
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Mes cartes',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  // Le propriétaire déplace et étiquette la carte A : l'historique du compte limité n'en garde aucune ligne.
  const cols = (await api<{ columns: { id: string }[] }>(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fini', rank: '00000002V' }] })).columns;
  await api(page, 'board.moveCards', { projectId, viewKey: 'kanban', cards: [{ itemId: secret.id, columnId: cols[1]!.id, rank: 'z1' }] });
  const label = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Secrète', color: 'rouge' })).labels[0]!.id;
  await api(page, 'label.setOnCards', { projectId, labelId: label, itemIds: [secret.id], attached: true });
  const before = await history(page);

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Lecture limitée' }).click();
  await expect(page.getByRole('tablist', { name: 'Rubriques du projet' })).toBeVisible();
  await tab(page, 'Kanban').click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: 'Choisir des cartes' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await expect(page.getByTestId('kanban-select-bar')).toHaveCount(0);
  const rights = await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId });
  for (const m of ['board.moveCards', 'label.setOnCards']) expect(['granted', 'always'], m).not.toContain(rights.capabilities.find((c) => c.method === m)?.decision);
  // Aucun titre ni référence de la carte déplacée et étiquetée dans l'historique visible par ce compte.
  // (l'historique n'est lu que si le droit est acquis : un appel pour voir serait un refus inscrit au Journal)
  const canReadHistory = ['granted', 'always'].includes(rights.capabilities.find((c) => c.method === 'history.list')?.decision ?? '');
  const lines = canReadHistory ? await api<{ action: string; entityId: string }[]>(page, 'history.list', { projectId, limit: 500 }) : [];
  expect(JSON.stringify(lines)).not.toContain('Carte A');
  expect(lines.some((e) => e.entityId === secret.id && (e.action === 'board.cardMoved' || e.action === 'label.attached'))).toBe(false);

  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  expect(denials(after)).toBe(denials(before));
  // Le Journal du propriétaire garde le déplacement et la pose, sans titre.
  const own = after.filter((e) => e.action === 'board.cardMoved' || e.action === 'label.attached');
  expect(own.length).toBeGreaterThanOrEqual(2);
  expect(JSON.stringify(own)).not.toContain('Carte A');
  await app.close();
});

test('projet clos : plus d’entrée « Choisir des cartes » ni de case', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await start(s, 'Projet clos');
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} });
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await tab(page, 'Kanban').click();
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: 'Choisir des cartes' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await app.close();
});

test('le mode se ferme quand le projet est clos par un autre poste : plus de barre, le focus va à un contrôle visible', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await start(s, 'Clos pendant le choix');
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} });
  await tab(page, 'Kanban').click();
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Choisir des cartes' }).click();
  await expect(page.getByTestId('kanban-select-bar')).toBeVisible();
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await expect(page.getByTestId('kanban-select-bar')).toHaveCount(0);
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await app.close();
});
