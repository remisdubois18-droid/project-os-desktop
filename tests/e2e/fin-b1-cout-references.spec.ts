/**
 * FIN-B1 — UC-19 : coût prévu dans les références d'un changement majeur, par les écrans, avec relance de l'application.
 * Méthode d'exemple (budget non validé, `tests/fixtures/example-methods.ts`) importée explicitement ; tout le reste se joue à l'écran :
 * ligne budgétaire créée, référence initiale, demande de changement instruite et approuvée, coût modifié, écart lu, nouvelle référence
 * liée au changement, relance, comparaison à chacune des deux références. Un projet dont la méthode ne configure pas de budget
 * ne montre aucune valeur de coût (jamais 0).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotagePhasesMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { enregistrerEtFermer, fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('coût dans les références d’un changement majeur : capture, écart, nouvelle référence, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Coût');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Coût'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotagePhasesMethod() });
  await api(page, 'projects.create', { name: 'Sans budget', methodKey: 'builtin.phases', methodVersion: '1.9.0' }); // version sans budget (C7)

  // Projet avec budget : création par l'assistant.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode par phases — exemple de pilotage/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte réseau');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  // Ligne budgétaire créée à l'écran : 12 000.
  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Ligne budgétaire' }).click();
  await dialog.getByLabel('Objet de la dépense').fill('Serveurs');
  await dialog.getByLabel('Montant prévu').fill('12000');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Référence initiale par l'écran.
  await ongletProjet(page, 'Références du planning');
  await page.getByRole('button', { name: 'Créer une référence…' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer la référence' }).click();
  await expect(dialog).toBeHidden();
  const budget = page.locator('[data-baseline="budget"]');
  await expect(budget.locator('tr[data-measure="planned"]')).toContainText(/12\s000/);

  // Demande de changement instruite (impact) puis approuvée.
  await ongletProjet(page, 'Changements', { exact: true });
  await page.getByRole('button', { name: '+ Demande de changement' }).click();
  await dialog.getByLabel('Titre').fill('Doubler la capacité');
  await dialog.getByLabel('Justification').fill('Charge en hausse');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const changeRow = page.locator('tr[data-item-ref="C-1"]');
  await changeRow.getByRole('button', { name: 'Doubler la capacité' }).click();
  await dialog.getByRole('button', { name: 'Instruire' }).click();
  await dialog.getByLabel('Impact sur le délai (jours)').fill('5');
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await changeRow.getByRole('button', { name: 'Doubler la capacité' }).click();
  await dialog.getByRole('button', { name: 'Approuver' }).click();
  await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  // Demande BAO-8-D22 (coordination) : attendre la fin de la transition (boîte du commentaire fermée) avant de fermer la fenêtre ;
  // sinon deux boutons « Annuler » coexistent, selon le rythme de la machine.
  await expect(dialog.getByLabel('Commentaire pour « Approuver »')).toBeHidden();
  await fermerFiche(dialog);
  await expect(changeRow).toContainText('Approuvée');

  // Le coût monte à 14 000 (modification à l'écran).
  await ongletProjet(page, 'Budget', { exact: true });
  await page.locator('tr', { hasText: 'Serveurs' }).getByRole('button', { name: 'Serveurs' }).click();
  await dialog.getByLabel('Montant prévu').fill('14000');
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();

  // Écart lu à l'écran, puis nouvelle référence liée au changement.
  await ongletProjet(page, 'Références du planning');
  const planned = page.locator('[data-baseline="budget"] tr[data-measure="planned"]');
  await expect(planned).toContainText(/12\s000/);
  await expect(planned).toContainText(/14\s000/);
  await expect(planned).toContainText(/\+2\s000/);
  await page.getByRole('button', { name: 'Créer une référence…' }).click();
  await expect(dialog.getByLabel('Demande de changement approuvée')).toHaveValue(/.+/);
  await dialog.getByRole('button', { name: 'Enregistrer la référence' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.baselines-list tbody tr')).toHaveCount(2);
  await expect(page.locator('[data-baseline="budget"] tr[data-measure="planned"]')).not.toContainText('+');

  // Relance : les deux références gardent leur coût.
  await app.close();
  ({ app, page } = await launch(s));
  const dialog2 = page.getByRole('dialog');
  await ouvrirProjet(page, 'Refonte réseau');
  await ongletProjet(page, 'Références du planning');
  await expect(page.locator('.baselines-list tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Comparer à la référence n° 1' }).click();
  const again = page.locator('[data-baseline="budget"] tr[data-measure="planned"]');
  await expect(again).toContainText(/12\s000/);
  await expect(again).toContainText(/14\s000/);
  await expect(again).toContainText(/\+2\s000/);
  await page.getByRole('button', { name: 'Comparer à la référence n° 2' }).click();
  await expect(page.locator('[data-baseline="budget"] tr[data-measure="planned"]')).toContainText(/14\s000/);
  await expect(page.locator('[data-baseline="budget"] tr[data-measure="planned"]')).not.toContainText('+');

  // Méthode sans budget : aucune valeur de coût inventée (ni 0), ni tableau de coût.
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Sans budget' }).click();
  await ongletProjet(page, 'Références du planning');
  await page.getByRole('button', { name: 'Créer une référence…' }).click();
  await dialog2.getByRole('button', { name: 'Enregistrer la référence' }).click();
  await expect(dialog2).toBeHidden();
  await expect(page.locator('[data-baseline="budget"]')).toHaveCount(0);
  await app.close();
});
