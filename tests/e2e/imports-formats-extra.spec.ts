/**
 * EC-45 (lot R6 du chantier R) : import d'une planification MPX depuis l'assistant d'import de l'application construite
 * (dialogue d'ouverture simulé) : format et table affichés, séparateur masqué, table des ressources consultable,
 * tâches importées avec leurs dates. UC-06.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWindows1252 } from '../../src/core/imports/encoding';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

const MPX = [
  'MPX,Microsoft Project for Windows,4.0,ANSI',
  '12,1,0,8:00,/,:,am,pm,0,0',
  '40,Nom,Initiales',
  '41,1,2',
  '50,Camille Martin,CM',
  '60,Nom,Début,Fin',
  '61,1,50,51',
  '70,Étude préalable,16/10/26 08:00,22/10/26 17:00',
  '70,Recette,02/11/26,06/11/26',
  '',
].join('\r\n');

test('planification MPX importée depuis l’assistant : table choisie, dates converties (formats MPX)', async () => {
  const s = sandbox();
  const file = join(s.root, 'planning.mpx');
  writeFileSync(file, encodeWindows1252(MPX));
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace MPX');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace MPX'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise planning');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();

  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.locator('.imports-source')).toContainText('planification MPX, table « Tâches »');
  await expect(page.getByLabel('Séparateur')).toHaveCount(0);
  await expect(page.getByText('Détecté : Windows-1252')).toBeVisible();
  // Table des ressources consultable, puis retour aux tâches.
  await page.getByLabel('Table du fichier de planification').selectOption('Ressources');
  await expect(page.locator('.imports-source')).toContainText('table « Ressources »');
  await page.getByLabel('Table du fichier de planification').selectOption('Tâches');
  await expect(page.locator('.imports-source')).toContainText('table « Tâches »');

  await page.getByLabel('Destination de la colonne « Nom »').selectOption('title');
  await page.getByLabel('Destination de la colonne « Fin »').selectOption('field:echeance');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const counts = page.getByRole('list', { name: 'Synthèse de l’aperçu' });
  await expect(counts.locator('[data-count="create"]')).toHaveText('2 à créer');
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await app.close();
});
