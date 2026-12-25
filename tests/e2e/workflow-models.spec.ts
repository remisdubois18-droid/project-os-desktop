/**
 * Modèles de workflow prédéfinis au Studio (décision R-06, écart EC-37) : choisir un modèle à la création d'un
 * workflow, le copier dans la méthode, le modifier librement (copies indépendantes), l'appliquer à un type, publier,
 * puis l'utiliser dans un projet.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

test('modèle de workflow copié dans la méthode, modifié, puis utilisé dans un projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Modèles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Modèles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Modèles');

  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // Modèle de départ : « Simple » par défaut ; le modèle choisi est décrit.
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  const model = page.getByLabel('Modèle de départ');
  await expect(model).toHaveValue('simple');
  await model.selectOption({ label: 'Rédaction et relecture' });
  await expect(page.locator('#studio-new-workflow-model-hint')).toContainText('l’abandon demande un commentaire. Copié dans la méthode, puis librement modifiable.');
  await page.getByLabel('Nouveaux statuts').fill('Relecture des livrables');
  await page.getByRole('button', { name: 'Ajouter ces statuts' }).click();
  const editor = page.getByRole('region', { name: 'Statuts Relecture des livrables' });
  await expect(editor.getByLabel('Libellé du statut 1')).toHaveValue('Brouillon');
  await expect(editor.getByLabel('Libellé du statut 5')).toHaveValue('Abandonné');
  await expect(editor.getByRole('group', { name: 'Transition Brouillon, À corriger → En relecture' })).toBeVisible();
  await expect(editor.getByRole('group', { name: 'Transition Tout statut → Abandonné' })).toBeVisible();
  // Copie librement modifiable.
  await editor.getByLabel('Libellé du statut 1').fill('Premier jet');
  await shot(page, 'ec37-01-modele-copie');

  // Seconde copie du même modèle : indépendante de la première (libellé d'origine, clé distincte).
  await page.getByLabel('Modèle de départ').selectOption({ label: 'Rédaction et relecture' });
  await page.getByLabel('Nouveaux statuts').fill('Relecture des notes');
  await page.getByRole('button', { name: 'Ajouter ces statuts' }).click();
  await expect(page.getByRole('region', { name: 'Statuts Relecture des notes' }).getByLabel('Libellé du statut 1')).toHaveValue('Brouillon');
  await page.getByRole('navigation', { name: 'Statuts' }).getByRole('button', { name: 'Relecture des livrables' }).click();
  await expect(editor.getByLabel('Libellé du statut 1')).toHaveValue('Premier jet');

  // Appliquer la copie modifiée au type « Action », enregistrer et publier.
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('tab', { name: 'Identité et usages', exact: true }).click(); // la liste « Statuts » du type est dans ce volet
  await page.getByLabel('Statuts', { exact: true }).selectOption({ label: 'Relecture des livrables' });
  await expect(page.getByRole('region', { name: 'Validation de la méthode' }).getByText(/: 0 bloquant,|aucune erreur bloquante/)).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('article', { name: 'Statuts Relecture des livrables' })).toContainText('Premier jet');

  // Projet : une action commence à l'état initial de la copie, et la suit.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet relu');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Rédiger le rapport');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  const row = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(row).toContainText('Rédiger le rapport');
  await expect(row).toContainText('Premier jet');
  await shot(page, 'ec37-02-projet');
  await app.close();
});
