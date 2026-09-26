/** UC-14 — migration d'un projet vers une nouvelle version de sa méthode, puis retour arrière. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';

test('examiner, accepter puis annuler une migration de méthode', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Migration');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Migration'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Projet volontairement créé sur l'ancienne version 1.0.0 (paramètres avancés).
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet ancien');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Version de la méthode').selectOption('1.0.0');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple · v1.0.0')).toBeVisible();

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer le marché');
  await dialog.getByLabel('Début').fill(today);
  await dialog.getByLabel('Échéance').fill(addDays(today, 9));
  await expect(dialog.locator('#item-f-duree')).toHaveCount(0); // pas de durée en 1.0.0
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Examen de l'impact puis migration.
  await page.getByRole('tab', { name: 'Fiche projet' }).click();
  await page.getByRole('button', { name: 'Examiner la migration vers 1.2.0' }).click();
  await expect(dialog).toContainText('Durée (jours calendaires)');
  await expect(dialog).toContainText('Nouveau champ');
  await shot(page, '11-migration-impact');
  await dialog.getByRole('button', { name: 'Migrer vers la version 1.2.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Méthode simple · v1.2.0')).toBeVisible();

  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Préparer le marché' }).click();
  await expect(dialog.locator('#item-f-duree')).toContainText('10');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Retour arrière : le projet revient en 1.0.0, la durée disparaît.
  await page.getByRole('tab', { name: 'Fiche projet' }).click();
  await page.getByRole('button', { name: 'Annuler la migration' }).click();
  await expect(page.getByText('Méthode simple · v1.0.0')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('annulée le');
  await page.getByRole('tab', { name: 'Historique' }).click();
  await expect(page.locator('.project-history')).toContainText('migration');
  await app.close();
});
