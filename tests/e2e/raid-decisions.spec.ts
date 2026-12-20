/**
 * BAO-11, étape 3 — décisions sur le produit construit : « pourquoi » manquant signalé puis renseigné, décision liée à
 * une réunion du projet puis déliée ; persistance après relance. Depuis l'audit du 18/12/2026 (REG-04), ces gestes sont dans le
 * registre des décisions : le RAID ne montre plus qu'un lien « Voir les décisions (N) » vers lui.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { raidMethod } from '../fixtures/raid/projet';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api(page: Page, steps: [string, unknown][]): Promise<unknown[]> {
  return page.evaluate(async (steps) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const out: unknown[] = [];
    for (const [method, params] of steps) {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      out.push(r.data);
    }
    return out;
  }, steps);
}

test('décisions : pourquoi signalé, réunion liée puis déliée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Décisions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Décisions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Décisions');

  const [draft] = (await api(page, [['methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.decisions', name: 'Méthode décisions' }]])) as { key: string; version: string }[];
  const definition = { ...raidMethod({ decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] }), key: draft!.key, version: draft!.version, name: 'Méthode décisions' };
  const [, , project] = (await api(page, [
    ['methods.updateDraft', { key: draft!.key, version: draft!.version, definition }],
    ['methods.publish', { key: draft!.key, version: draft!.version }],
    ['projects.create', { name: 'Projet décisions', methodKey: draft!.key }],
  ])) as [unknown, unknown, { id: string }];
  await api(page, [
    ['items.create', { projectId: project.id, typeKey: 'decision', title: 'Choix du fournisseur' }],
    ['items.create', { projectId: project.id, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2026-11-27' } }],
  ]);

  await ouvrirProjet(page, 'Projet décisions');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const section = page.locator('[data-raid-section="decisions"]');
  await expect(section.locator('tr')).toHaveCount(0);
  await section.getByRole('button', { name: 'Voir les décisions (1)' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu du projet' }).locator('[data-tab="tab:decisions"]')).toHaveAttribute('aria-current', 'page');
  const row = page.locator('.decision-register-table tr[data-item-ref="D-1"]');
  await expect(row.locator('[data-decision-cell="pourquoi-manquant"]')).toHaveText('« Pourquoi » manquant');
  await expect(row).toContainText('Aucune réunion liée');

  // Lier à une réunion du projet (seuls les éléments de trait « réunion » sont proposés).
  await row.getByRole('button', { name: 'Lier à une réunion' }).click();
  const select = row.getByLabel('Réunion de D-1');
  await expect(select.locator('option')).toHaveText(['— choisir —', 'R-1 Comité de pilotage (27/11/2026)']);
  await select.selectOption({ label: 'R-1 Comité de pilotage (27/11/2026)' });
  await row.getByRole('button', { name: 'Lier', exact: true }).click();
  await expect(row.locator('[data-decision-cell="reunion"]')).toContainText('R-1 Comité de pilotage');
  await expect(row).not.toContainText('Aucune réunion liée');
  await shot(page, 'bao11-04-decision-reunion');

  // « Pourquoi » renseigné dans la fiche : le signal disparaît.
  await row.getByRole('button', { name: /D-1 Choix du fournisseur/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Pourquoi').fill('Seul fournisseur à tenir le délai.');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Seul fournisseur à tenir le délai.');
  await expect(row.locator('[data-decision-cell="pourquoi-manquant"]')).toHaveCount(0);

  // Relance : le lien est conservé ; puis délier.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet décisions');
  await ongletProjet(page, 'Registre des décisions', { exact: true });
  const again = page.locator('.decision-register-table tr[data-item-ref="D-1"]');
  await expect(again.locator('[data-decision-cell="reunion"]')).toContainText('R-1 Comité de pilotage');
  await again.getByRole('button', { name: 'Délier D-1 de R-1' }).click();
  await expect(again).toContainText('Aucune réunion liée');
  await app.close();
});
