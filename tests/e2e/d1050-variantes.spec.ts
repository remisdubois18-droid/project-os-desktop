/** D-1050 et D-1051 (UC-16), dans l'application construite : essayer une variante à la souris, la comparer, en reprendre un changement, l'annuler. Dates fixes lointaines. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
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

test('variante : essayer, comparer, reprendre, annuler ; chance de tenir la date', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = async (title: string, debut: string, echeance: string) => (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { debut, echeance } })).id;
  const a = await mk('Recenser les besoins', '2031-10-13', '2031-10-17');
  const b = await mk('Rédiger le cahier', '2031-10-20', '2031-10-31');
  const c = await mk('Consulter les fournisseurs', '2031-11-03', '2031-11-14');
  await api(page, 'links.create', { projectId, fromId: b, toId: a, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: c, toId: b, kind: 'depends_on' });
  const real = async () => (await api<{ title: string; fields: Record<string, string> }[]>(page, 'items.list', { projectId })).map((i) => `${i.title} ${i.fields.debut} ${i.fields.echeance}`).sort();
  const before = await real();

  await ongletProjet(page, 'Planning');
  await page.getByTestId('planning-switch').getByText('Gantt').click();
  await page.getByTestId('plan-variants').click();
  await page.getByTestId('plan-variant-new').click();
  await page.getByLabel('Nom de la variante').fill('Deux semaines de plus');
  await page.getByTestId('variant-name-save').click();
  await expect(page.getByTestId('variant-summary')).toHaveText('Aucun changement pour l’instant.');

  // Glisser la première barre : les suivantes sont repoussées, dans la variante seulement.
  const bar = page.locator(`.wx-bar[data-task-id=":${a}"]`);
  await bar.scrollIntoViewIfNeeded();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId('variant-summary')).toContainText('3 changements.');
  expect(await real()).toEqual(before);
  await shot(page, 'd1050-variante');

  await page.getByTestId('variant-open-compare').click();
  await expect(page.getByTestId('variant-compare').locator('tbody tr')).toHaveCount(3);
  await shot(page, 'd1050-comparer');
  await page.getByTestId('variant-compare').locator('tbody input').first().uncheck();
  await page.getByTestId('variant-adopt').click();
  await expect(page.getByText('2 changements repris dans le projet.')).toBeVisible();
  await expect(page.getByTestId('variant-summary')).toContainText('1 changement.');
  const taken = await real();
  expect(taken.filter((x) => before.includes(x))).toHaveLength(1);
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  await expect(page.getByTestId('variant-summary')).toContainText('3 changements.');
  expect(await real()).toEqual(before);

  // Annuler dans la variante, puis revenir au projet : la variante reste.
  await page.getByTestId('variant-close').click();
  await expect(page.getByTestId('variant-bar')).toHaveCount(0);
  await page.getByTestId('plan-variants').click();
  await page.getByRole('menuitem', { name: 'Deux semaines de plus' }).click();
  await expect(page.getByTestId('variant-summary')).toContainText('3 changements.');
  await page.getByTestId('variant-remove').click();
  await page.getByRole('button', { name: 'Supprimer la variante' }).click();
  await expect(page.getByTestId('variant-bar')).toHaveCount(0);
  expect(await real()).toEqual(before);

  // D-1051 : chance de tenir la date ; un réglage changé est retrouvé à la réouverture.
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-chance').click();
  await expect(page.getByTestId('chance-answer')).toContainText('de chances de finir au plus tard le 14/11/2031');
  await expect(page.getByTestId('chance-weights').locator('tbody tr')).toHaveCount(3);
  const normal = await page.getByTestId('chance-dates').innerText();
  await expect(page.locator('[data-chart="chance-fins"]')).toHaveAttribute('data-chart-status', 'ready');
  await shot(page, 'd1051-chance');
  await page.getByTestId('chance-spread').selectOption('high');
  await expect(page.getByTestId('chance-dates')).not.toHaveText(normal);
  await page.getByTestId('chance-target').fill('2032-02-27');
  await expect(page.getByTestId('chance-answer')).toContainText('plus de 99 %');
  // D-1325 : la date se garde quand on quitte le champ, ici en fermant la fenêtre.
  const target = async () => (await api<{ content: { target: string | null } }[]>(page, 'study.list', { projectId, kind: 'chance' }))[0]?.content.target;
  expect(await target()).toBeNull();
  await page.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect.poll(target).toBe('2032-02-27');
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-chance').click();
  await expect(page.getByTestId('chance-spread')).toHaveValue('high');
  await expect(page.getByTestId('chance-target')).toHaveValue('2032-02-27');
  expect(await real()).toEqual(before);
  await app.close();
});
