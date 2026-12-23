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
import { launch, sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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

async function setup(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Limites');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Limites'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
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

test('projet clos : le menu de la colonne ne propose plus que « Replier la colonne » ; aucun tri', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId, columnId } = await setup('Projet clos');
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await ongletProjet(page, 'Kanban', { exact: true });
  const menu = page.locator(`.kanban-col[data-column-id="${columnId}"]`).getByTestId('kanban-col-menu');
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Trier…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Copier la colonne…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem')).toHaveCount(1);
  await expect(page.getByRole('menuitem', { name: 'Replier la colonne' })).toHaveCount(1);
  await app.close();
});
