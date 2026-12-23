/**
 * Écart EC-10 (réponse D-B1) dans l'application assemblée : le Studio organise la fiche projet en sections avec
 * l'éditeur de sections existant ; après publication, la « Fiche projet » d'un projet présente ces sections, une
 * section repliée s'ouvre sur erreur, rien n'est masqué ; la mise en page est conservée après relance.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

test('fiche projet en sections : Studio, publication, projet, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Fiches');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fiches'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const dialog = page.getByRole('dialog');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // Studio : copie de la méthode simple, fiche projet organisée en deux sections.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Champs du projet' }).click();
  await page.getByRole('tab', { name: 'Mise en page de la fiche' }).click(); // volet « Mise en page de la fiche » (les champs sont dans l'autre volet)
  const layout = page.getByRole('region', { name: 'Mise en page de la fiche projet' });
  await layout.getByRole('button', { name: 'Organiser en sections' }).click();
  await layout.getByLabel('Intitulé de la nouvelle section').fill('Calendrier');
  await layout.getByLabel('Premier champ de la section').selectOption({ label: 'Date de début' });
  await layout.getByRole('button', { name: 'Ajouter la section' }).click();
  await layout.getByLabel('Section du champ Date de fin prévue').selectOption({ label: 'Calendrier' });
  const calendrier = layout.getByRole('group', { name: 'Section Calendrier' });
  await calendrier.getByLabel('Repliée à l’ouverture').check();
  await expect(calendrier.getByRole('list', { name: 'Champs de la section Calendrier' })).toHaveText(/Date de début.*Date de fin prévue/s);
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await shot(page, 'ec10-01-studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\) v1\.0\.0/ })).toBeVisible();

  // Projet sur la copie : la fiche projet présente les sections ; la section repliée reste lisible.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet en sections');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Fiche projet');
  const general = page.locator('fieldset.form-section[data-section="informations_generales"]');
  await expect(general.locator('legend')).toHaveText('Informations générales');
  await expect(general.getByLabel('Objectif')).toBeVisible();
  const folded = page.locator('details.form-section[data-section="calendrier"]');
  await expect(folded.locator('summary')).toHaveText('Calendrier');
  await expect(folded).not.toHaveAttribute('open', '');
  await folded.locator('summary').click();
  await folded.getByLabel('Date de fin prévue').fill('2026-12-31');
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await expect(page.getByText('Fiche projet enregistrée')).toBeVisible();
  await shot(page, 'ec10-02-fiche');
  await app.close();

  // Relance : mise en page et valeur conservées.
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet en sections');
  await ongletProjet(page, 'Fiche projet');
  const again = page.locator('details.form-section[data-section="calendrier"]');
  await again.locator('summary').click();
  await expect(again.getByLabel('Date de fin prévue')).toHaveValue('2026-12-31');
  await app.close();
});
