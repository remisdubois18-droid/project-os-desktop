/**
 * EFC-13 (audit du 21/12/2026) et D-1252, sur l'application construite : l'onglet « Licences » de l'Aide donne la licence de Project OS, puis les composants livrés
 * avec leur version et leur licence, où trouver leurs sources, et le texte complet des licences.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

test('aide › Licences : Project OS, composants, versions, licences et textes', async () => {
  const react = (JSON.parse(readFileSync('node_modules/react/package.json', 'utf8')) as { version: string }).version;
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Licences');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Licences'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  await rubrique(page, 'Aide');
  await page.getByRole('tab', { name: 'Licences' }).click();
  const panel = page.getByTestId('help-logiciels-libres');
  await expect(panel).toContainText('Tous droits réservés. Project OS n’est pas un logiciel libre');
  await panel.getByRole('button', { name: 'Licence de Project OS' }).click();
  await expect(panel.getByLabel('Licence de Project OS')).toContainText('Aucun autre droit n\'est accordé.');
  await shot(page, 'd1252-licences');
  await expect(panel.getByRole('row', { name: /^mpxj .* LGPL-2\.1-or-later / })).toBeVisible();
  // Plus livrés depuis le 2026-12-22 (choix du propriétaire).
  await expect(panel.getByRole('row', { name: /^(LibreOffice|eSpeak NG) / })).toHaveCount(0);

  await panel.getByRole('button', { name: /^Voir les \d+ bibliothèques/ }).click();
  await expect(panel.getByRole('row', { name: `react ${react} MIT`, exact: true })).toBeVisible();

  await panel.getByRole('button', { name: 'Codes sources et droits accordés' }).click();
  await expect(panel.getByLabel('Codes sources et droits accordés')).toContainText('Où trouver le code source');
  await panel.getByRole('button', { name: 'Textes complets des licences' }).click();
  const texts = panel.getByLabel('Textes complets des licences');
  await expect(texts).toContainText('Copyright (c) Meta Platforms, Inc. and affiliates.');
  await expect(texts).toContainText('Copyright (c) Microsoft Corporation');
  await app.close();
});
