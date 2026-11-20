/**
 * BAO-11, étape 4 — revues de risques dans le centre « Rappels » sur le produit construit : méthode de test publiée par
 * l'API (bloc de revue), risque dont la revue est en retard ; le groupe « Échéances des modules » le montre après les
 * autres groupes, le nombre du bouton le compte, la ligne ouvre la fiche.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { raidMethod } from '../fixtures/raid/projet';
import { isoToday, launch, sandbox, shot } from './app';

const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue' };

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

test('rappels : la revue en retard d’un risque est dans « Échéances des modules »', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rappels RAID');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rappels RAID'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels RAID');

  const today = isoToday();
  const [draft] = (await api(page, [['methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.rappels_raid', name: 'Méthode rappels RAID' }]])) as { key: string; version: string }[];
  const definition = { ...raidMethod({ riskReviews: [REVIEW] }), key: draft!.key, version: draft!.version, name: 'Méthode rappels RAID' };
  const [, , project] = (await api(page, [
    ['methods.updateDraft', { key: draft!.key, version: draft!.version, definition }],
    ['methods.publish', { key: draft!.key, version: draft!.version }],
    ['projects.create', { name: 'Projet rappels RAID', methodKey: draft!.key }],
  ])) as [unknown, unknown, { id: string }];
  await api(page, [
    ['items.create', { projectId: project.id, typeKey: 'risque', title: 'Retard de livraison', fields: { probabilite: 'probable', impact: 'fort', prochaine_revue: addDays(today, -10) } }],
    // Revue lointaine : aucun rappel.
    ['items.create', { projectId: project.id, typeKey: 'risque', title: 'Météo', fields: { prochaine_revue: addDays(today, 60) } }],
  ]);

  // Relance : le centre relit les projets à l'ouverture de l'espace.
  await app.close();
  ({ app, page } = await launch(s));
  const button = page.getByTestId('reminders-button');
  await expect(button).toBeVisible({ timeout: 20_000 });
  await expect(button).toHaveAccessibleName(/Rappels du jour : 1/);
  await button.click();
  const panel = page.getByTestId('reminders-panel');
  const group = panel.locator('[data-group="modules"]');
  await expect(group.getByRole('heading')).toHaveText('Échéances des modules (1)');
  await expect(group).toContainText('Revue du risque : Retard de livraison');
  await expect(group).toContainText('Projet rappels RAID');
  await expect(group).not.toContainText('Météo');
  await expect(panel.locator('[data-group]')).toHaveCount(1);
  await shot(page, 'bao11-05-rappels-modules');

  await group.getByRole('button', { name: /Revue du risque : Retard de livraison/ }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Retard de livraison/ })).toBeVisible();
  await app.close();
});
