/** D-687 et D-688, dans l'application assemblée : un modèle de schéma se dessine dans le Studio, sert de départ dans un projet, et un schéma de projet se garde comme modèle. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { geste } from './helpers/modeles';
import { ongletProjet } from './helpers/onglets-projet';

test('D-687, D-688 : du modèle de schéma au schéma du projet, et retour', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Schémas');
  const dialog = page.getByRole('dialog');

  // Depuis l'accueil du Studio : une procédure.
  await rubrique(page, 'Modèles');
  await shot(page, 'd687-01-accueil');
  await page.locator('[data-create="diagram"]').click();
  await expect(page.getByRole('heading', { name: 'Nouveau modèle de schéma' })).toBeVisible();
  await page.locator('[data-create="procedure"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Accueil d’une demande');
  await dialog.getByRole('button', { name: 'Créer et dessiner' }).click();
  const editeur = page.getByTestId('diagram-editor');
  await expect(editeur).toHaveAttribute('data-diagram-kind', 'procedure');
  await expect(page.getByLabel('Tâche reliée')).toHaveCount(0);
  await page.getByTestId('diagram-add').click();
  await page.getByLabel('Libellé', { exact: true }).fill('Vérifier la demande');
  await page.keyboard.press('Enter');
  await page.getByTestId('diagram-save').click();
  await expect(editeur).toHaveAttribute('data-dirty', 'false');
  await expect(page.getByTestId('diagram-announce')).toContainText('Modèle enregistré');
  await shot(page, 'd687-02-modele-procedure');
  await page.getByTestId('diagram-close').click();

  // Un tableau blanc, parti d'un tracé fourni.
  await page.locator('[data-create="diagram"]').click();
  await page.locator('[data-create="whiteboard"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Atelier de cadrage');
  await dialog.getByLabel('Point de départ').selectOption('ideas');
  await dialog.getByRole('button', { name: 'Créer et dessiner' }).click();
  await expect(page.getByTestId('whiteboard-editor')).toBeVisible();
  await shot(page, 'd687-03-modele-tableau-blanc');
  await page.getByTestId('diagram-close').click();
  const lignes = page.locator('.studio-home-list [data-template]');
  await expect(lignes).toHaveCount(2);
  await geste(page, 'Atelier de cadrage', 'Renommer…');
  await dialog.getByLabel('Nom du modèle').fill('Atelier');
  await dialog.getByRole('button', { name: 'Renommer' }).click();
  await expect(page.locator('[data-template="Atelier"]')).toBeVisible();
  await shot(page, 'd687-04-liste');

  // Dans un projet, le modèle est proposé pour sa sorte seulement ; le schéma en est une copie.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Schémas');
  await page.getByTestId('diagram-new').click();
  await expect(dialog.getByLabel('Point de départ')).toHaveCount(0);
  await dialog.getByRole('radio', { name: /^Procédure/ }).check();
  await dialog.getByLabel('Titre du schéma').fill('Demandes du guichet');
  await dialog.getByLabel('Point de départ').selectOption({ label: 'Accueil d’une demande' });
  await shot(page, 'd688-01-point-de-depart');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(page.getByTestId('diagram-plan')).toContainText('Vérifier la demande');
  await page.getByTestId('diagram-add').click();
  await page.getByLabel('Libellé', { exact: true }).fill('Répondre');
  await page.keyboard.press('Enter');

  // Et retour : le dessin à l'écran se garde comme modèle.
  await page.getByTestId('diagram-keep-template').click();
  await dialog.getByLabel('Nom du modèle').fill('Demande avec réponse');
  // Les raccourcis du dessin ne jouent pas derrière la fenêtre.
  await page.keyboard.press('Control+s');
  await page.keyboard.press('Alt+n');
  await dialog.getByRole('button', { name: 'Annuler' }).focus();
  await page.keyboard.press('Delete');
  await expect(editeur).toHaveAttribute('data-version', '1');
  await expect(page.getByTestId('diagram-plan')).toContainText('Répondre');
  await shot(page, 'd688-02-garder-comme-modele');
  await dialog.getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(dialog).toBeHidden();
  await page.getByTestId('diagram-save').click();
  await expect(editeur).toHaveAttribute('data-dirty', 'false');

  await rubrique(page, 'Modèles');
  await page.getByRole('button', { name: /^Demande avec réponse/ }).click();
  await expect(page.getByTestId('diagram-plan')).toContainText('Répondre');
  await page.getByTestId('diagram-close').click();
  // Le premier modèle n'a pas changé.
  await page.locator('[data-template="Accueil d’une demande"] .studio-home-row').click();
  await expect(page.getByTestId('diagram-plan')).toContainText('Vérifier la demande');
  await expect(page.getByTestId('diagram-plan')).not.toContainText('Répondre');
  // Un clic sur la rubrique ramène à la liste.
  await rubrique(page, 'Modèles');
  await geste(page, 'Atelier', 'Archiver');
  await expect(page.locator('[data-template="Atelier"]')).toHaveCount(0);
  await app.close();
});
