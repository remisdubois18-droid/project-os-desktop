/**
 * UC-19 — changement majeur : référence initiale, demande instruite puis approuvée avec son impact,
 * nouvelle référence liée au changement, comparaison avec l'état initial conservé (dates des livrables et dates
 * prévues des jalons de phase, écart EC-27), persistance après relance.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { enregistrerEtFermer, fermerFiche } from './helpers/fiche';

test('changement majeur : nouvelle référence sans écraser l’état initial', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Changements');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Changements'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail usagers');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  // Un livrable planifié.
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Livrables', { exact: true });
  await page.getByRole('button', { name: '+ Livrable' }).click();
  await dialog.getByLabel('Titre').fill('Maquettes validées');
  await dialog.getByLabel('Échéance').fill('2027-03-01');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Jalon de sortie du cadrage planifié : sa date prévue est capturée avec la référence (écart EC-27).
  await ongletProjet(page, 'Étapes et jalons');
  const milestone = page.getByLabel('Date prévue du jalon « Validation du cadrage »');
  await milestone.fill('2027-01-15');
  await milestone.press('Enter');
  await expect(page.getByText('jalon le 15/01/2027')).toBeVisible();

  // Référence initiale.
  await ongletProjet(page, 'Références du planning');
  await expect(page.getByText('Aucune référence enregistrée')).toBeVisible();
  await page.getByRole('button', { name: 'Créer une référence…' }).click();
  await expect(dialog.getByLabel('Libellé')).toHaveValue('Référence initiale');
  await dialog.getByRole('button', { name: 'Enregistrer la référence' }).click();
  await expect(dialog).toBeHidden();
  const list = page.locator('.baselines-list');
  await expect(list.locator('tr[data-baseline="1"]')).toContainText('Référence initiale');
  await expect(page.locator('.baselines-tab')).toContainText('L’état actuel du projet est identique à cette référence.');

  // Demande de changement : l'approbation exige un impact, puis un commentaire d'arbitrage.
  await ongletProjet(page, 'Changements', { exact: true });
  await page.getByRole('button', { name: '+ Demande de changement' }).click();
  await dialog.getByLabel('Titre').fill('Ajouter le paiement en ligne');
  await dialog.getByLabel('Justification').fill('Demande du comité des usagers');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const changeRow = page.locator('tr[data-item-ref="C-1"]');
  await changeRow.getByRole('button', { name: 'Ajouter le paiement en ligne' }).click();
  await dialog.getByRole('button', { name: 'Instruire' }).click();
  await expect(dialog.getByRole('button', { name: 'Approuver' })).toBeDisabled();
  await expect(dialog.locator('.reasons')).toContainText('Décrivez au moins un impact');
  await dialog.getByLabel('Impact sur le délai (jours)').fill('14');
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await changeRow.getByRole('button', { name: 'Ajouter le paiement en ligne' }).click();
  await dialog.getByRole('button', { name: 'Approuver' }).click();
  await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité de pilotage');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
  await fermerFiche(dialog);
  await expect(changeRow).toContainText('Approuvée');

  // Le planning bouge en conséquence.
  await ongletProjet(page, 'Livrables', { exact: true });
  await page.locator('tr[data-item-ref="L-1"]').getByRole('button', { name: 'Maquettes validées' }).click();
  await dialog.getByLabel('Échéance').fill('2027-03-15');
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Étapes et jalons');
  await milestone.fill('2027-01-29');
  await milestone.press('Enter');
  await expect(page.getByText('jalon le 29/01/2027')).toBeVisible();

  // Écarts avec la référence initiale, puis nouvelle référence liée au changement approuvé.
  await ongletProjet(page, 'Références du planning');
  await expect(page.getByRole('status').filter({ hasText: 'pas encore donné lieu' })).toContainText('C-1');
  const dueGap = page.locator('.baseline-compare tr[data-item-ref="L-1"][data-field="due"]');
  await expect(dueGap).toContainText('01/03/2027');
  await expect(dueGap).toContainText('15/03/2027');
  await expect(dueGap).toContainText('+10 jours de travail');
  const milestoneGap = page.locator('[data-baseline="jalons"] tr[data-phase="cadrage"]');
  await expect(milestoneGap).toContainText('15/01/2027');
  await expect(milestoneGap).toContainText('29/01/2027');
  await expect(milestoneGap).toContainText('+10 jours de travail');
  await expect(page.getByRole('list', { name: 'Éléments ajoutés depuis la référence' })).toContainText('C-1');
  await page.getByRole('button', { name: 'Créer une référence…' }).click();
  await expect(dialog.getByLabel('Demande de changement approuvée')).toHaveValue(/.+/);
  await expect(dialog.getByLabel('Libellé')).toHaveValue('Après C-1 — Ajouter le paiement en ligne');
  await dialog.getByRole('button', { name: 'Enregistrer la référence' }).click();
  await expect(dialog).toBeHidden();
  await expect(list.locator('tr[data-baseline="2"]')).toContainText('C-1');
  await expect(list.locator('tbody tr')).toHaveCount(2);
  await expect(page.getByText('pas encore donné lieu')).toHaveCount(0);
  await expect(page.locator('.baselines-tab')).toContainText('L’état actuel du projet est identique à cette référence.');
  await page.getByRole('button', { name: 'Comparer à la référence n° 1' }).click();
  await expect(page.locator('.baseline-compare tr[data-item-ref="L-1"][data-field="due"]')).toContainText('+10 jours de travail');
  await shot(page, '14-references');

  // L'historique trace l'arbitrage et la nouvelle référence.
  await ongletProjet(page, 'Historique');
  const history = page.locator('.project-history');
  await expect(history).toContainText('Accord du comité de pilotage');
  await expect(history).toContainText('Référence n° 2 « Après C-1 — Ajouter le paiement en ligne » enregistrée');
  await app.close();

  // Relance : les deux références sont conservées, la référence initiale reste comparable.
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Portail usagers');
  await ongletProjet(page, 'Références du planning');
  await expect(page.locator('.baselines-list tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Comparer à la référence n° 1' }).click();
  await expect(page.locator('.baseline-compare tr[data-item-ref="L-1"][data-field="due"]')).toContainText('+10 jours de travail');
  await expect(page.locator('[data-baseline="jalons"] tr[data-phase="cadrage"]')).toContainText('+10 jours de travail');
  await app.close();
});
