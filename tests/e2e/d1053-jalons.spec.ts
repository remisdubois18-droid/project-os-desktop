/** D-1053 (UC-16, UC-19), dans l'application construite : jalons qui glissent d'une référence du planning à l'autre. Dates fixes lointaines. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

test('jalons qui glissent : une courbe et un tableau, des références à aujourd’hui', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  const { method } = await api<{ method: { definition: { objectTypes: { key: string; traits: string[]; roles?: Record<string, string> }[] } } }>(page, 'projects.get', { id: projectId });
  const type = method.definition.objectTypes.find((t) => t.traits.includes('milestone'))!;
  const key = (type.roles!.date ?? type.roles!.due)!;
  const mk = (title: string, date: string) => api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: type.key, title, fields: { [key]: date } });
  const move = async (i: { id: string; rev: number }, date: string) => Object.assign(i, await api<{ rev: number }>(page, 'items.update', { id: i.id, rev: i.rev, fields: { [key]: date } }));
  const a = await mk('Cahier validé', '2031-10-13');
  const b = await mk('Site ouvert', '2031-12-01');
  await mk('Budget accordé', '2031-09-15');

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Planning');
  await page.getByTestId('planning-switch').getByText('Gantt').click();
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-trend').click();
  const dialog = page.getByRole('dialog', { name: 'Jalons qui glissent' });
  await expect(dialog).toContainText('Aucune référence enregistrée');
  await api(page, 'baselines.capture', { projectId, label: 'Départ' });
  await move(a, '2031-10-20');
  await api(page, 'baselines.capture', { projectId, label: 'Septembre' });
  await move(a, '2031-11-03');
  await move(b, '2031-12-15');
  await api(page, 'baselines.capture', { projectId, label: 'Octobre' });
  await move(b, '2031-12-08');

  await expect(page.getByTestId('trend-answer')).toContainText('2 jalons ont reculé');
  const rows = page.getByTestId('trend-table').locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Fin du planning');
  await expect(rows.nth(1)).toContainText('Cahier validé');
  await expect(rows.nth(1).locator('td').last()).toHaveText('+ 21 j');
  await expect(rows.nth(3).locator('td').last()).toHaveText('tenu');
  await shot(page, 'd1053-jalons');
  await app.close();
});
