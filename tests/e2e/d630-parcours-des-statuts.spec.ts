/**
 * D-630 à D-634, dans l'application assemblée : le Studio dessine les statuts, réserve un passage, explique un statut et propose un
 * automatisme ; le projet créé avec cette méthode applique ces réglages.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

const theme = (page: Page, nom: 'dark' | 'light') => page.locator('html').evaluate((el, t) => el.setAttribute('data-theme', t), nom);

test('D-630 à D-634 : du dessin des statuts à la fiche', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Parcours');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Parcours'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Parcours');

  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /^Copier «\sMéthode simple\s» v/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Suivi contrôlé');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();

  // Le dessin suit les statuts déclarés.
  const dessin = page.getByTestId('workflow-drawing');
  await expect(dessin.locator('[data-state]').first()).toBeVisible();
  await page.getByLabel('Nouveaux statuts').fill('Contrôle');
  await page.getByLabel('Modèle de départ').selectOption({ label: 'Double contrôle : préparé puis contrôlé par une autre personne' });
  await page.getByRole('button', { name: 'Ajouter ces statuts' }).click();
  await expect(dessin.locator('[data-state]')).toHaveCount(5);
  await expect(dessin.locator('[data-passage="a_controler>controle"]')).toContainText('réservé');
  await dessin.scrollIntoViewIfNeeded();
  await shot(page, 'd630-01-dessin');

  // Depuis un statut : ce qu'il permet, et un passage de plus.
  await dessin.locator('[data-state="a_preparer"]').click();
  const depuis = page.getByTestId('workflow-from');
  await expect(depuis).toContainText('Remettre au contrôle');
  await depuis.getByLabel('Ajouter un passage vers').selectOption({ label: 'Contrôlé' });
  await depuis.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dessin.locator('[data-passage="a_preparer>controle"]')).toBeVisible();
  await shot(page, 'd630-02-depuis-un-statut');
  await theme(page, 'dark');
  await shot(page, 'd630-03-dessin-sombre');
  await theme(page, 'light');

  // Le tableau montre les mêmes passages et en ajoute d'une case.
  await page.getByRole('button', { name: 'Tableau', exact: true }).click();
  const tableau = page.getByTestId('workflow-matrix');
  await expect(tableau.locator('[data-cell="a_preparer>controle"]')).toContainText('Permis');
  await tableau.locator('[data-cell="controle>abandonne"]').click();
  await expect(tableau.locator('[data-cell="controle>abandonne"]')).toContainText('Permis');
  await shot(page, 'd630-04-tableau');
  await page.getByRole('button', { name: 'Dupliquer ces statuts' }).click();
  await expect(page.getByRole('button', { name: 'Contrôle (copie)', exact: true })).toBeVisible();

  // Les statuts des actions : un passage réservé, ouvert depuis le dessin.
  await page.locator('#studio-workflows-0').click();
  await page.getByRole('radio', { name: /^Seulement ceux de la liste/ }).check();
  await page.getByRole('button', { name: 'Dessin', exact: true }).click();
  const depart = dessin.locator('[data-state]').first();
  await expect(depart).toBeVisible();
  const passage = page.getByRole('group', { name: /^Passage .*→ Terminée$/ }).first();
  await dessin.locator('[data-passage$=">terminee"], [data-passage$=">termine"], [data-passage$=">fait"]').first().click();
  await expect(passage).toBeVisible();
  await passage.getByLabel('Une autre personne que celle du changement de statut précédent').check();
  await shot(page, 'd631-01-passage-reserve');
  const premier = page.getByRole('group', { name: /^Statut / }).first();
  await premier.getByLabel('Consigne').fill('Vérifier que la demande est complète avant de commencer.');
  await premier.getByLabel('Durée conseillée (jours)').fill('5');
  await premier.getByRole('button', { name: /^Choisir une couleur/ }).click();
  await expect(premier.getByLabel('Couleur', { exact: true })).toBeFocused();
  await shot(page, 'd632-01-consignes');

  // Un automatisme proposé aux projets.
  const proposes = page.getByTestId('method-flows');
  await proposes.locator('.flow-recipe').first().click();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(proposes.locator('[data-flow]')).toHaveCount(1);
  await proposes.scrollIntoViewIfNeeded();
  await shot(page, 'd634-01-automatismes-proposes');

  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main')).toContainText('par une autre personne que la précédente');
  await expect(page.getByRole('main')).toContainText('Automatismes proposés aux projets');

  // Le projet : l'automatisme se choisit, la fiche dit la consigne et la réserve.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Suivi contrôlé/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Poste client');
  await expect(page.getByTestId('wizard-flows').getByRole('checkbox')).not.toBeChecked();
  await shot(page, 'd634-02-assistant');
  await page.getByTestId('wizard-flows').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Relire le dossier');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Automatismes');
  await expect(page.getByTestId('flows').locator('[data-flow]')).toHaveCount(1);
  await ongletProjet(page, 'Actions');
  await page.locator('.view-list tr[data-item-ref="A-1"]').getByRole('button', { name: /Relire le dossier/ }).first().click();
  await expect(dialog.getByTestId('item-state-advice')).toContainText('Vérifier que la demande est complète');
  await expect(dialog.getByTestId('item-state-advice')).toContainText('5 jours conseillés');
  await expect(dialog.locator('.transition-reserved').first()).toContainText('une autre personne');
  await shot(page, 'd632-02-fiche');
  await app.close();
});
