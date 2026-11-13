/**
 * W4-6 (D-222), observation 2 de W3-6 : le refus d’un fichier illisible est annoncé par un lecteur d’écran (rôle « alert »),
 * au connecteur par fichier comme à l’import, avec le texte en mots simples. UC-06 (import), connecteurs par fichier.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { CONNECTEUR_FICHIER_ILLISIBLE, IMPORT_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';
import { api, creerEspace, nav, stubOpenDialog } from './w3-6-aide';

// UTF-16 sans marque à majorité cyrillique : octets nuls au motif ambigu, refusé par les deux écrans.
function fichierIllisible(racine: string): string {
  const fichier = join(racine, 'cyrillique.csv');
  writeFileSync(fichier, Buffer.from('Заголовок\tОтветственный\r\nЗадача первая\tИван Петров\r\nЗадача вторая\tМария\r\n', 'utf16le'));
  return fichier;
}

test('W4-6 : le refus d’un fichier illisible est une alerte au connecteur par fichier', async () => {
  const s = sandbox();
  const fichier = fichierIllisible(s.root);
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Espace refus alerte');
  await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });

  await nav(page, 'Connecteurs');
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await page.getByLabel('Nom de la connexion').fill('Suivi refusé');
  await stubOpenDialog(app, fichier);
  await page.getByRole('button', { name: 'Fichier existant…' }).click();
  await expect(page.getByRole('alert').filter({ hasText: CONNECTEUR_FICHIER_ILLISIBLE })).toBeVisible();
  await app.close();
});

test('W4-6 : le refus d’un fichier illisible est une alerte à l’import', async () => {
  const s = sandbox();
  const fichier = fichierIllisible(s.root);
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Espace refus import');
  await nav(page, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise refusée');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, fichier);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('alert').filter({ hasText: IMPORT_FICHIER_ILLISIBLE })).toBeVisible();
  await app.close();
});
