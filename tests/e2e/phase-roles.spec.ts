/**
 * UC-09, ADR-R7 (lot R7 du chantier R) : rôles de projet déclarés au Studio (pilote d'une phase, décideur de son
 * jalon), publiés, puis attribués dans un projet (« Phases et jalons ») ; information seulement, aucun droit.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

test('rôles de projet : déclarés au Studio, cités par une phase, attribués dans le projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rôles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rôles'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rôles');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Studio : copie de la méthode par phases, deux rôles, pilote et décideur de la première phase.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click(); // plusieurs versions fournies : la plus récente
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('tab', { name: 'Étapes' }).click();
  await page.getByLabel('Libellé du nouveau rôle de projet').fill('Chef de projet');
  await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
  await page.getByLabel('Libellé du nouveau rôle de projet').fill('Sponsor');
  await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
  // Rôle jamais cité : signalé par la simulation, sans bloquer.
  // D-168 : avec des points à vérifier, seule la phrase de comptage parle (0 bloquant).
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant, \d+ à vérifier/);
  await page.getByLabel('Rôle pilote de l’étape 1').selectOption({ label: 'Chef de projet' });
  await page.getByLabel('Rôle décideur du jalon de l’étape 1').selectOption({ label: 'Sponsor' });
  await expect(page.getByRole('button', { name: 'Retirer le rôle Sponsor' })).toBeDisabled();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Projet : rôles listés, attribution, rappel dans la phase en cours.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à rôles');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const roles = page.locator('[data-phases="roles"]');
  await expect(roles).toContainText('ils ne donnent ni ne retirent aucun droit');
  await expect(roles.locator('tr[data-role="sponsor"]')).toContainText('décide le jalon de');
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Dominique Durand');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (non attribué)');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Rôle « Sponsor » attribué à Dominique Durand');
  await app.close();
});
