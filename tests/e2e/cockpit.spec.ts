/** UC-15 — le tableau de bord reflète les données réelles du projet. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

test('tableau de bord : retards, blocages, prochaine action, décisions attendues, prochaine réunion', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Cockpit');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Cockpit'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet suivi');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  const createAction = async (title: string, due: string) => {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(title);
    await dialog.getByLabel('Échéance').fill(due);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createAction('Relancer le fournisseur', addDays(today, -3)); // A-1 en retard
  await createAction('Valider le budget', addDays(today, 10)); // A-2 bloquée ensuite
  await createAction('Préparer la recette', addDays(today, 5)); // A-3

  // A-2 passe à « Bloquée » depuis sa fiche.
  await page.locator('[data-cockpit="prochaine-action"]').waitFor();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Valider le budget' }).click();
  await dialog.getByRole('button', { name: 'Bloquée' }).click();
  await expect(dialog.locator('[data-state="bloquee"]')).toBeVisible();
  await fermerFiche(dialog);

  // Une décision à instruire et une réunion à venir.
  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir le prestataire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByLabel('Date').fill(addDays(today, 2));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="retards"]')).toContainText('A-1');
  await expect(page.locator('[data-cockpit="retards"]')).not.toContainText('A-3');
  await expect(page.locator('[data-cockpit="blocages"]')).toContainText('A-2');
  // ERG-11 (audit du 21/12) : A-1, déjà « En retard », n'est pas répétée dans « Prochaine action ».
  await expect(page.locator('[data-cockpit="prochaine-action"]')).not.toContainText('A-1');
  await expect(page.locator('[data-cockpit="decisions"]')).toContainText('D-1');
  await expect(page.locator('[data-cockpit="prochaine-reunion"]')).toContainText('R-1');
  await expect(page.locator('[data-cockpit="prochain-jalon"]')).toContainText('Aucun jalon à venir.');
  await expect(page.locator('[data-cockpit="avancement"]')).toContainText('0 terminé sur 3');
  await shot(page, '09-cockpit');

  // Terminer A-1 : il quitte les retards et l'avancement progresse.
  await page.locator('[data-cockpit="retards"]').getByRole('button', { name: /Relancer le fournisseur/ }).click();
  await dialog.getByRole('button', { name: 'Terminée' }).click();
  await fermerFiche(dialog);
  await expect(page.locator('[data-cockpit="retards"]')).toContainText('Aucun élément en retard.');
  await expect(page.locator('[data-cockpit="avancement"]')).toContainText('1 terminé sur 3');
  await expect(page.locator('[data-cockpit="prochaine-action"]')).toContainText('A-3');
  await app.close();
});
