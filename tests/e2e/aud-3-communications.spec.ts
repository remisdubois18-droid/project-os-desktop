/**
 * AUD-3 (D-216) — Communications, application assemblée :
 * 1. un texte modifié et non enregistré n'est pas perdu quand on ouvre une autre communication puis qu'on revient (ni en ajoutant
 *    une communication) ; il disparaît une fois enregistré ;
 * 2. le message de copie nomme le format sans parenthèses imbriquées ni libellé mis en minuscules.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

test('communications : brouillon gardé en changeant de communication ; message de copie lisible', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Communications');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Communications'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet brouillon');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await ongletProjet(page, 'Communications');

  await page.getByLabel('Partir d’un modèle').selectOption({ label: 'Alerte de retard' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const title = page.getByLabel('Titre', { exact: true });
  await expect(title).toHaveValue('Alerte de retard');
  await title.fill('Alerte modifiée, pas encore enregistrée');

  // Ouvrir une autre communication, puis revenir : le texte tapé est toujours là.
  await page.getByRole('button', { name: '+ Communication', exact: true }).click();
  await expect(title).toHaveValue('Nouvelle communication');
  await page.locator('[data-comm="liste"]').getByRole('button', { name: 'Alerte de retard' }).click();
  await expect(title).toHaveValue('Alerte modifiée, pas encore enregistrée');
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();

  // Enregistré : plus de brouillon, la liste porte le nouveau titre, et revenir ne ressort rien d'ancien.
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Communication enregistrée')).toBeVisible();
  await page.locator('[data-comm="liste"]').getByRole('button', { name: 'Nouvelle communication' }).click();
  await page.locator('[data-comm="liste"]').getByRole('button', { name: 'Alerte modifiée, pas encore enregistrée' }).click();
  await expect(title).toHaveValue('Alerte modifiée, pas encore enregistrée');
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

  // Message de copie : le libellé du format tel qu'écrit, sans parenthèses imbriquées.
  await page.getByRole('radio', { name: /Mail/ }).check();
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié au format « Mail (objet + corps) »')).toBeVisible();
  await page.getByRole('radio', { name: /Teams/ }).check();
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié au format « Teams (Markdown simple) »')).toBeVisible();
});
