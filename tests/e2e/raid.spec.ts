/**
 * BAO-11, étape 1 — parcours sur le produit construit : régler le bloc RAID dans le Studio (exemple « Problème » ajouté au
 * brouillon, puis publié), créer un problème, le voir dans l'onglet « RAID », une seule fois (D3 : les actions n'y sont plus).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique, nouveauProjet } from './helpers/espaces';

test('RAID : bloc réglé dans le Studio, problème créé et vu dans l’onglet RAID', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('RAID');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'RAID'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('RAID');

  // Studio : copie de la méthode simple, exemple « Problème » ajouté au brouillon par l'emplacement du module.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode RAID');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode RAID/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const raid = page.locator('[data-raid="studio"]');
  await expect(raid.getByRole('checkbox', { name: 'Décision' })).toHaveCount(0);
  await raid.getByRole('button', { name: 'Ajouter un registre des problèmes (exemple à valider)' }).click();
  await expect(raid.getByRole('status')).toContainText('Ajouté au brouillon : type d’élément « Problème » (références PB-…)');
  await expect(raid.getByRole('checkbox', { name: 'Problème' })).toBeChecked();
  // Deuxième demande : refus écrit, rien n'est remplacé.
  await raid.getByRole('button', { name: 'Ajouter un registre des problèmes (exemple à valider)' }).click();
  await expect(raid.getByRole('alert')).toContainText('existe déjà : rien n’est remplacé');
  await shot(page, 'bao11-01-studio');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(dialog).toBeHidden();

  // Projet de cette méthode : onglet RAID, problème créé, vu une fois.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode RAID/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Chantier');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const problems = page.locator('[data-raid-section="problems"]');
  await expect(problems).toContainText('Aucun élément dans cette sélection.');
  // D3 : une section vide est repliée ; un clic sur son titre la déplie et donne son bouton.
  await expect(problems.getByRole('button', { name: 'Nouvel élément : Problème' })).toBeHidden();
  await problems.locator('summary').click();
  await problems.getByRole('button', { name: 'Nouvel élément : Problème' }).click();
  await dialog.getByLabel('Titre').fill('Matériau non conforme');
  await pickPerson(dialog.getByLabel('Personne en charge'), 'Carla');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const row = problems.locator('tr[data-item-ref="PB-1"]');
  await expect(row).toContainText('Matériau non conforme');
  await expect(row).toContainText('Ouvert');
  await expect(row).toContainText('Carla');
  await expect(page.locator('[data-raid="vue"] tr[data-item-ref="PB-1"]')).toHaveCount(1);
  await expect(problems.getByRole('heading')).toContainText('(1)');
  await shot(page, 'bao11-02-onglet');
  // Un clic sur la référence ouvre la fiche.
  await row.getByRole('button', { name: /PB-1/ }).click();
  await expect(dialog.getByLabel('Titre')).toHaveValue('Matériau non conforme');
  await app.close();
});
