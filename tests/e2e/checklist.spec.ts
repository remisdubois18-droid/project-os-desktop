/** UC-31 (P3b) — liste à cocher libre sur une action : créer, cocher, déplacer, retirer, relancer et retrouver. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche, plusDOptions } from './helpers/fiche';

test('liste à cocher d’une action : créée, cochée, conservée après relance ; absente d’une décision', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Listes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Listes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à cases');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer la recette');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Préparer la recette' }).click();

  await plusDOptions(dialog); // D5 : sections secondaires sous « Plus d’options »
  const block = dialog.getByTestId('checklist-block');
  await expect(block).toContainText('Aucune case');
  for (const text of ['Écrire le scénario', 'Faire valider', 'Archiver']) {
    await block.getByLabel('Nouvelle case').fill(text);
    await block.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(block.locator(`[data-checklist-entry="${text}"]`)).toBeVisible();
  }
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('0/3');
  // Case pilotée par l'espace : l'état change après l'écriture, on attend le résultat plutôt que `check()`.
  await block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' }).click();
  await expect(block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' })).toBeChecked();
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('1/3');
  await block.getByRole('button', { name: 'Monter la case « Archiver »' }).click();
  await expect(block.locator('[data-checklist-entry]').nth(1)).toHaveAttribute('data-checklist-entry', 'Archiver');
  await block.getByRole('button', { name: 'Retirer la case « Faire valider »' }).click();
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('1/2');
  await shot(page, 'checklist-01-action');
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();

  // Relance : la liste est relue depuis l'espace.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('link', { name: 'Projet à cases' }).or(page.getByRole('button', { name: 'Projet à cases' })).first().click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Préparer la recette' }).click();
  await plusDOptions(page.getByRole('dialog')); // D5 : sections secondaires sous « Plus d’options »
  const again = page.getByRole('dialog').getByTestId('checklist-block');
  await expect(page.getByRole('dialog').getByTestId('checklist-counter')).toHaveText('1/2');
  await expect(again.locator('[data-checklist-entry]').first()).toHaveAttribute('data-checklist-entry', 'Écrire le scénario');
  await expect(again.getByRole('checkbox', { name: 'Case « Écrire le scénario »' })).toBeChecked();
  await expect(again.getByRole('checkbox', { name: 'Case « Archiver »' })).not.toBeChecked();
  await fermerFiche(page.getByRole('dialog'));

  // Une décision n'a pas de liste à cocher.
  await page.getByRole('button', { name: 'Autre… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill('Choisir le prestataire');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await ongletProjet(page, 'Registre des décisions');
  await page.getByRole('button', { name: 'Choisir le prestataire' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('checklist-block')).toHaveCount(0);
  await app.close();
});
