/**
 * BAO-15, étape 2 (UC-19) — produit construit : un livrable planifié, une référence, l'échéance repoussée, puis le
 * livrable validé ; l'onglet « Impacts et fins réelles » montre l'échéance à la référence, l'échéance actuelle, la date
 * réelle (tirée de l'historique) et les écarts en jours de travail ; persistance après relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('dates réelles de fin : référence, prévu actuel, réel et écarts', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Fins réelles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Fins réelles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Fins réelles');

  const today = toIsoDate(new Date());
  const later = addDays(today, 7);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail usagers', methodKey: 'builtin.phases' });
  let l = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'livrable', title: 'Maquettes validées', fields: { echeance: today } });
  await api(page, 'baselines.capture', { projectId: project.id, label: 'Référence initiale' });
  l = await api(page, 'items.update', { id: l.id, rev: l.rev, fields: { echeance: later } });
  await api(page, 'items.transition', { id: l.id, rev: l.rev, to: 'valide' });
  const done = (await api<{ at: string; changes: { field: string; after: unknown }[] }[]>(page, 'history.list', { entityId: l.id })).find((e) => e.changes.some((c) => c.field === 'state' && c.after === 'valide'))!;
  const real = toIsoDate(new Date(done.at));

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Portail usagers' }).first().click();
  await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
  const check = async () => {
    const row = page.locator('.changes-ends tr[data-item-ref="L-1"]');
    await expect(row.locator('[data-col="reference"]')).toHaveText(formatDateFr(today));
    await expect(row.locator('[data-col="actuel"]')).toHaveText(formatDateFr(later));
    await expect(row.locator('[data-col="reel"]')).toHaveText(formatDateFr(real));
    if (real === today) await expect(row.locator('[data-col="ecart-reference"]')).toHaveText('0 jour de travail');
    await expect(row.locator('[data-col="ecart-actuel"]')).toHaveText(/^−\d+ jours? de travail$/);
  };
  await check();
  await shot(page, 'bao15-02-fins-reelles');
  await app.close();

  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Portail usagers' }).first().click();
  await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
  await check();
  await app.close();
});
