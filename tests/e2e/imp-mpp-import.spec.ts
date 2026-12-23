/**
 * IMP-MPP (UC-06) — un vrai planning `.mpp` (fichier d'essai du projet MPXJ, Project 2010, format MPP14) importé par
 * l'écran d'import, comme un XML de projet : correspondances avec les colonnes des liens, aperçu, import des 5 tâches.
 * Exige le lecteur facultatif préparé et les fichiers d'essai (`npm run prepare:mpp -- --echantillons`, JDK 21) ;
 * absents, l'essai s'ignore avec ce motif (rien n'est prouvé) ; PROJECT_OS_REQUIRE_MPP=1 en fait un échec.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { copyFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

const sample = resolve('build/mpp-echantillons/mpp14relations.mpp');
const prepared = existsSync(resolve('build/mpp/component.json')) && existsSync(sample);

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('import d’un vrai .mpp (MPP14) : colonnes des liens proposées, 5 tâches importées', async () => {
  if (!prepared && process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error('PROJECT_OS_REQUIRE_MPP=1 : composant .mpp ou fichiers d’essai absents (npm run prepare:mpp -- --echantillons).');
  test.skip(!prepared, 'Composant .mpp ou fichiers d’essai absents (build/mpp, build/mpp-echantillons ; npm run prepare:mpp -- --echantillons, JDK 21) : rien n’est prouvé');
  const s = sandbox();
  const file = join(s.root, 'planning.mpp');
  copyFileSync(sample, file);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace MPP');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace MPP'));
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
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.imports-source')).toContainText('planning.mpp');
  await expect(page.getByLabel('Destination de la colonne « Types des liens »')).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Décalages des liens »')).toBeVisible();
  await page.getByLabel('Destination de la colonne « Nom »').selectOption('title');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible();
  await page.getByRole('button', { name: 'Importer 5 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('5 créés');
  await app.close();
});
