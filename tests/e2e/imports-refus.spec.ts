/**
 * QA-05, MC13-R-1 (lot R6 du chantier R) : un fichier refusé au chargement (octets nuls au motif ambigu : UTF-16 LE
 * sans BOM à majorité cyrillique) ne montre à l'écran que le refus : ni encodage ni séparateur « détectés », ni résumé
 * « N lignes de données », ni invitation à associer une colonne. Garde de `npm run verify` (le test de Q est hors
 * `verify`). UC-06.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { IMPORT_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';
import { rubrique } from './helpers/espaces';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('aperçu d’un fichier refusé (octets nuls) : seul le refus est affiché', async () => {
  const s = sandbox();
  const file = join(s.root, 'cyrillique.txt');
  writeFileSync(file, Buffer.from('Заголовок\tОтветственный\r\nЗадача первая\tИван Петров\r\nЗадача вторая\tМария\r\n', 'utf16le'));
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace refus');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace refus'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise refusée');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();

  const summary = page.locator('.imports-source');
  await expect(summary).toContainText('aucune ligne lue (voir le problème signalé)');
  await expect(summary).not.toContainText(/\d+ lignes? de données/);
  await expect(page.getByText(IMPORT_FICHIER_ILLISIBLE, { exact: true })).toBeVisible();
  await expect(page.getByText(/^Détecté\s:/)).toHaveCount(0);
  await expect(page.getByText('Associez une colonne au titre', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Le fichier est vide', { exact: false })).toHaveCount(0);
  // Sélecteurs laissés au choix de la personne, sans valeur donnée comme détectée.
  await expect(page.getByLabel('Séparateur').locator('option:checked')).toHaveText('Automatique (—)');
  await expect(page.getByLabel('Encodage').locator('option:checked')).toHaveText('Automatique (—)');
  await app.close();
});

test('MC18-R-9 : CSV de plus de 5 000 lignes refusé, sans « Détecté : … » ni résumé de lignes', async () => {
  const s = sandbox();
  const file = join(s.root, 'trop-long.csv');
  writeFileSync(file, 'Intitulé;Responsable\n' + Array.from({ length: 5001 }, (_, i) => `Tâche ${i};Zoé`).join('\n') + '\n');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace long');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace long'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise longue');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();

  await expect(page.getByText(/plus de 5 000 lignes/).first()).toBeVisible();
  await expect(page.locator('.imports-source')).toContainText('aucune ligne lue (voir le problème signalé)');
  await expect(page.getByText(/^Détecté\s:/)).toHaveCount(0);
  await app.close();
});
