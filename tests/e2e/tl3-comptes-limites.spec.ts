/**
 * TL3 — compte à lecture partielle : le filtre commun fonctionne sur ce que le compte lit, sans appel refusé ni refus inscrit au
 * Journal, sans critère « étiquette » ni « terminé », et sans écrire aucun événement (D-66, D-84). Les cases se pilotent par clic puis
 * attente de l'état.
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

const history = (page: Page) => api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });

test('compte limité : Liste, Calendrier et Planning filtrent ce qu’il lit ; aucun refus, aucun événement, ni étiquette ni « terminé »', async () => {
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
  for (const title of ['Rapport annuel', 'Réunion', 'Rapport mensuel']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} });
  const urgent = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  const first = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'C-1')!;
  await api(page, 'label.attach', { itemId: first.id, labelId: urgent });
  await api(page, 'board.setDone', { itemId: first.id, done: true });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  // Lit le projet et ses éléments, mais ni les étiquettes ni la marque « Terminé » (droits d'un autre groupe).
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  // Le Journal se lit sous le compte d'origine (le compte limité ne le lit pas) : relevé avant, puis après le retour.
  const before = await history(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Lecture limitée' }).click();
  await expect(page.getByRole('tablist', { name: 'Rubriques du projet' })).toBeVisible();

  const tabs = await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab').allTextContents();
  expect(tabs).toEqual(expect.arrayContaining(['Liste', 'Calendrier', 'Planning']));
  const seen: string[] = [];
  for (const name of ['Liste', 'Calendrier', 'Planning']) {
    const tab = page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name, exact: true });
    seen.push(name);
    await tab.click();
    await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
    await page.getByTestId('kanban-filter-open').click();
    const dlg = page.getByRole('dialog', { name: 'Filtrer les éléments' });
    await expect(dlg).toBeVisible();
    // Ni critère « étiquette », ni critère « terminé » : le compte ne les lit pas.
    await expect(dlg.getByTestId('kanban-filter-labels')).toHaveCount(0);
    await expect(dlg.getByTestId('kanban-filter-done')).toHaveCount(0);
    await dlg.locator('#kanban-filter-text').fill('rapport');
    await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId('kanban-labels-limited')).toBeVisible();
    await expect(page.getByTestId('kanban-filter-banner')).toBeVisible();
    if (name === 'Liste') await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(2);
    await page.getByTestId('kanban-filter-clear').click();
    await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);
  }
  expect(seen).toEqual(['Liste', 'Calendrier', 'Planning']);

  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  const content = (h: { entityKind: string }[]) => h.filter((e) => !e.entityKind.startsWith('access')).length;
  expect(denials(after)).toBe(denials(before));
  expect(content(after)).toBe(content(before));
  await app.close();
});
