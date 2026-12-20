/**
 * BAO-11, étape 2 — revue des risques sur le produit construit : méthode de test publiée par l'API (bloc de revue et de
 * résiduel), risque dont la revue est en retard, « Marquer revu » avec la date choisie, revue sortie du retard,
 * historique de l'élément, persistance après relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { raidMethod } from '../fixtures/raid/projet';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { fermerFiche } from './helpers/fiche';

const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue', residualProbabilityField: 'probabilite_residuelle', residualImpactField: 'impact_residuel', reviewEveryDays: 30 };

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

test('revue des risques : en retard, « Marquer revu », historique, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Revues');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Revues'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Revues');

  const today = isoToday();
  const [draft] = (await api(page, [['methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.revues', name: 'Méthode revues' }]])) as { key: string; version: string }[];
  const definition = { ...raidMethod({ riskReviews: [REVIEW] }), key: draft!.key, version: draft!.version, name: 'Méthode revues' };
  const [, , project] = (await api(page, [
    ['methods.updateDraft', { key: draft!.key, version: draft!.version, definition }],
    ['methods.publish', { key: draft!.key, version: draft!.version }],
    ['projects.create', { name: 'Projet revues', methodKey: draft!.key }],
  ])) as [unknown, unknown, { id: string }];
  await api(page, [
    ['items.create', { projectId: project.id, typeKey: 'risque', title: 'Retard de livraison', fields: { probabilite: 'probable', impact: 'fort', proprietaire: 'Alice', prochaine_revue: addDays(today, -3), probabilite_residuelle: 'possible', impact_residuel: 'modere' } }],
  ]);

  await ouvrirProjet(page, 'Projet revues');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const reviews = page.locator('[data-raid="revues"]');
  await expect(reviews.locator('[data-raid="revues-nombres"]')).toHaveText('En retard : 1 · À faire : 0 · À planifier : 0');
  const row = reviews.locator('tr[data-review-ref="RQ-1"]');
  await expect(row).toHaveAttribute('data-review-status', 'late');
  await expect(row).toContainText('En retard');
  await expect(row).toContainText('4 · Moyen'); // résiduel : Possible (2) × Modéré (2), règle du registre
  await shot(page, 'bao11-03-revue-retard');

  await row.getByRole('button', { name: 'Marquer revu' }).click();
  const next = row.getByLabel('Prochaine revue de RQ-1');
  await expect(next).toHaveValue(addDays(today, 30)); // écart proposé, modifiable
  await next.fill(addDays(today, 45));
  await row.getByRole('button', { name: 'Confirmer la revue' }).click();
  await expect(row).toHaveAttribute('data-review-status', 'later');
  await expect(row).toContainText(formatDateFr(today));
  await expect(row).toContainText(formatDateFr(addDays(today, 45)));
  await expect(reviews.locator('[data-raid="revues-nombres"]')).toHaveText('En retard : 0 · À faire : 0 · À planifier : 0');

  // Historique de l'élément : la revue est une écriture ordinaire.
  await row.getByRole('button', { name: 'RQ-1' }).click();
  const dialog = page.getByRole('dialog');
  const history = dialog.locator('.history-list');
  await expect(history).toContainText('Dernière revue');
  await expect(history).toContainText('Prochaine revue');
  await fermerFiche(dialog);

  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet revues');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await expect(page.locator('[data-raid="revues"] tr[data-review-ref="RQ-1"]')).toHaveAttribute('data-review-status', 'later');
  await app.close();
});
