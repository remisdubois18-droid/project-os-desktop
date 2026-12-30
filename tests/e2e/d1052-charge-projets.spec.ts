/** D-1052 (UC-16, UC-18, UC-21), dans l'application construite : charge sous le Gantt, projet essayé plus tard dans la feuille de route, lissage entre projets. Dates fixes lointaines. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { setPersonCapacity } from './helpers/capacite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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

test('charge sous le Gantt, projet déplacé pour essayer, lissage entre projets', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const mkProject = async (name: string) => (await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' })).id;
  const p1 = await mkProject('Socle technique');
  const p2 = await mkProject('Ouverture du site');
  const { roles } = (await api<{ method: { definition: { objectTypes: { key: string; roles: Record<string, string> }[] } } }>(page, 'projects.get', { id: p1 })).method.definition.objectTypes.find((t) => t.key === 'action')!;
  const mk = async (projectId: string, title: string, start: string, due: string, who: string, charge: number) =>
    (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { [roles.start!]: start, [roles.due!]: due, [roles.assignee!]: who, charge } })).id;
  await setPersonCapacity(page, 'Camille', 5);
  await setPersonCapacity(page, 'Dominique', 5);
  const a = await mk(p1, 'Installer les serveurs', '2031-10-13', '2031-10-17', 'Camille', 5);
  await mk(p1, 'Configurer', '2031-10-13', '2031-10-17', 'Camille', 2);
  await mk(p1, 'Vérifier', '2031-10-20', '2031-10-31', 'Dominique', 6);
  const o = await mk(p2, 'Ouvrir le site', '2031-10-20', '2031-10-24', 'Camille', 5);
  await mk(p2, 'Bilan', '2031-12-01', '2031-12-05', 'Dominique', 1);
  await api(page, 'links.create', { projectId: p2, fromId: o, toId: a, kind: 'depends_on' });
  const real = async () => JSON.stringify([await api(page, 'items.list', { projectId: p1 }), await api(page, 'items.list', { projectId: p2 })]);
  const before = await real();

  // Charge sous le Gantt : la semaine du 13 est sous la barre du 13 au 17, et passe en surcharge.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Socle technique');
  await ongletProjet(page, 'Planning');
  await page.getByTestId('planning-switch').getByText('Gantt').click();
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-load').click();
  const load = page.getByTestId('plan-load');
  await expect(page.getByTestId('plan-load-title')).toContainText('Une surcharge.');
  const over = load.getByRole('list', { name: 'Charge de Camille' }).getByRole('listitem').first();
  await expect(over).toHaveAttribute('aria-label', /7 j pour 5, en surcharge/);
  const bar = page.locator(`.wx-bar[data-task-id=":${a}"]`);
  await bar.scrollIntoViewIfNeeded();
  await expect.poll(async () => Math.abs((await over.boundingBox())!.x - (await bar.boundingBox())!.x)).toBeLessThan(4);
  await shot(page, 'd1052-charge-gantt');

  // Feuille de route : glisser « Socle technique » de deux semaines ; rien n'est écrit.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Feuille de route');
  const row = page.locator('[data-roadmap-row="Socle technique"]');
  const rb = (await row.locator('[data-roadmap-bar]').boundingBox())!;
  const track = (await row.locator('.roadmap-track').boundingBox())!;
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.mouse.down();
  await page.mouse.move(rb.x + rb.width / 2 + track.width * 0.05, rb.y + rb.height / 2, { steps: 8 });
  await expect(row.locator('.roadmap-tried-tip')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId('roadmap-try-weeks')).toContainText('plus tard');
  await expect(page.getByTestId('roadmap-try-effect')).toContainText('dépendance ne tiendrait plus');
  await page.getByTestId('roadmap-try-project').selectOption({ label: 'Ouverture du site' });
  await page.getByTestId('roadmap-try-project').selectOption({ label: 'Socle technique' });
  await page.getByRole('button', { name: 'Une semaine plus tard' }).click();
  await expect(page.getByTestId('roadmap-try-weeks')).toHaveText('1 semaine plus tard');
  await expect(page.getByTestId('roadmap-try-effect')).toContainText('Fin le 07/11/2031, au lieu du 31/10/2031');
  await expect(page.getByTestId('roadmap-try-effect')).toContainText('1 personne passerait en surcharge');
  await shot(page, 'd1052-feuille-de-route');
  await page.getByTestId('roadmap-try-close').click();
  await expect(page.locator('[data-roadmap-tried]')).toHaveCount(0);
  expect(await real()).toEqual(before);

  // Lissage entre projets : deux tâches de plus la semaine du 20, dans l'autre projet, qui a de la marge.
  const n = await mk(p2, 'Former', '2031-10-20', '2031-10-24', 'Camille', 4);
  await vuePortefeuille(page, 'Charge partagée');
  await page.getByRole('button', { name: 'Simuler un arbitrage pour Camille (j)' }).click();
  await page.getByTestId('scenario-level').click();
  const dialog = page.getByRole('dialog', { name: 'Simuler un arbitrage — Camille' });
  await expect(dialog.locator('[data-scenario="message"]')).toContainText('Le scénario A');
  await expect(dialog.locator('[data-scenario-option="A"] li').first()).toBeVisible();
  await shot(page, 'd1052-lissage');
  expect((await api<{ fields: Record<string, string> }>(page, 'items.get', { id: n })).fields[roles.start!]).toBe('2031-10-20');
  await app.close();
});
