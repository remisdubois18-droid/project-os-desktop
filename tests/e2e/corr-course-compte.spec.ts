/**
 * CORR-COURSE-COMPTE (D-116) : le compte change **pendant** que le tableau de bord, le Kanban et la répartition (dépliée)
 * chargent — sans se poser d'abord (contrairement à `settleBeforeSwitch` de T8) — et aucun refus n'est inscrit au
 * Journal pour un compte qui n'a rien tenté. Compte « Lou » : lit les projets et les éléments, pas le tableau (`board.*`).
 * Refus témoin provoqué exprès à la fin : prouve que les vrais refus restent inscrits.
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
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name, exact: true });

test('CORR-COURSE-COMPTE : changements de compte pendant les chargements du tableau de bord, du Kanban et de la répartition — aucun refus inscrit, sauf le témoin', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Course compte');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Course compte'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Course');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Course')!.id;
  for (const title of ['Rapport', 'Réunion', 'Bilan']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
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
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  await page.locator('.sidebar-sub').getByRole('button', { name: 'Course' }).click();
  const names = ['Tableau de bord', 'Kanban'];
  for (let round = 0; round < 4; round++) {
    for (const name of names) {
      // Changement de compte lancé tout de suite après l'ouverture de la rubrique : aucune attente de fin de lecture.
      await tab(page, name).click();
      if (name === 'Tableau de bord') {
        const toggle = page.getByTestId('board-spread-toggle');
        if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
      }
      await api(page, 'access.selectAccount', { accountId: round % 2 === 0 ? lou.id : owner.id });
      await api(page, 'access.selectAccount', { accountId: round % 2 === 0 ? owner.id : lou.id });
    }
  }
  await page.waitForTimeout(500);

  // Refus témoin (compte Lou, `board.get` sans droit) : prouve que les vrais refus restent inscrits.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(api(page, 'board.get', { projectId, viewKey: 'kanban' })).rejects.toThrow();
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).toEqual(['board.get']);
  await app.close();
});
