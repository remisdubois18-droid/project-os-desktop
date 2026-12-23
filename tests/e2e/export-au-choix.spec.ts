/**
 * SAV-1 (REV-DE-2, UC-03) — export au choix dans l'application assemblée : chiffré par défaut ; « en clair »
 * seulement après l'avertissement confirmé ; « Annuler » n'écrit rien.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
async function stubSave(app: ElectronApplication, save: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, save);
}

test('export chiffré par défaut, export en clair après l’avertissement', async () => {
  const poste = sandbox();
  const sorties = join(poste.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const { app, page } = await launch(poste);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace export');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(poste.workspaces, 'Espace export'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace export');
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);

  // Par défaut : chiffré, mot de passe demandé ; aucun bouton « en clair ».
  await expect(page.getByRole('radio', { name: /Chiffré par un mot de passe/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Exporter les données en clair…' })).toHaveCount(0);
  const PW = 'mot-de-passe-e2e';
  const chiffre = join(sorties, 'export.posexport');
  await stubSave(app, chiffre);
  await page.getByLabel('Mot de passe de l’export').fill(PW);
  await page.getByLabel('Confirmation').last().fill(PW);
  await page.getByRole('button', { name: 'Exporter les données (chiffré)…' }).click();
  await expect(page.getByText('Données exportées (chiffrées)')).toBeVisible();
  // Enveloppe POSENC : première ligne = en-tête JSON `project-os/encrypted`, genre `export` ; document illisible.
  const onDisk = readFileSync(chiffre, 'utf8');
  expect(JSON.parse(onDisk.slice(0, onDisk.indexOf('\n')))).toMatchObject({ format: 'project-os/encrypted', kind: 'export' });
  expect(onDisk).not.toContain('project-os/export');

  // En clair : avertissement obligatoire ; « Annuler » n'écrit rien (vérifié après l'export suivant, vers un autre nom).
  const annule = join(sorties, 'annule.json');
  await stubSave(app, annule);
  await page.getByLabel('Mot de passe de l’export').fill('saisi-puis-abandonne');
  await page.getByRole('radio', { name: /En clair/ }).check();
  await expect(page.getByLabel('Mot de passe de l’export')).toHaveCount(0);
  await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
  const warning = page.getByRole('dialog', { name: 'Exporter en clair ?' });
  await expect(warning).toContainText('lisible par quiconque l’obtient');
  await warning.getByRole('button', { name: 'Annuler' }).click();
  await expect(warning).toBeHidden();
  const clair = join(sorties, 'export.json');
  await stubSave(app, clair);

  await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
  await page.getByRole('dialog', { name: 'Exporter en clair ?' }).getByRole('button', { name: 'Exporter en clair' }).click();
  await expect(page.getByText('Données exportées (en clair)')).toBeVisible();
  expect(JSON.parse(readFileSync(clair, 'utf8'))).toMatchObject({ format: 'project-os/export' });
  expect(existsSync(annule)).toBe(false);
  // Le mot de passe saisi n'est pas conservé : revenir à « Chiffré » montre des champs vides.
  await page.getByRole('radio', { name: /Chiffré par un mot de passe/ }).check();
  await expect(page.getByLabel('Mot de passe de l’export')).toHaveValue('');
  await app.close();
});
