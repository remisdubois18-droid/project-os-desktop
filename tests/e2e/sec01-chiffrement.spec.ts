/**
 * SEC-01 (audit du 2026-12-11), décision D-315 : chiffrement des données de l'espace, parcours sur l'application construite.
 * 1. Claire crée un espace avec son mot de passe : la base `workspace.sqlite` n'est pas une base SQLite lisible en clair.
 * 2. Rubrique « Coffre des secrets » : base chiffrée, mot de passe choisi ; un mauvais mot de passe actuel est refusé, le bon
 *    permet de le changer.
 * 3. Autre poste (réglages vierges, même dossier) : l'ouverture demande le mot de passe de l'espace ; l'ancien est refusé,
 *    le nouveau ouvre l'espace ; relancé sur ce poste, l'espace se rouvre sans rien demander.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('espace chiffré : base illisible, mot de passe changé, ouverture sur un autre poste avec le mot de passe', async () => {
  const s = sandbox();
  const dir = join(s.workspaces, 'chiffre');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace chiffré');
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  // Mot de passe trop court puis confirmation différente : refusés à l'écran, rien n'est créé.
  await page.locator('#ws-password').fill('court');
  await page.locator('#ws-password2').fill('court');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Contrôle du navigateur (8 caractères au moins) : le formulaire n'est pas envoyé.
  await expect(page.locator('#ws-password:invalid')).toHaveCount(1);
  await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
  await page.locator('#ws-password').fill('premier-mot-de-passe');
  await page.locator('#ws-password2').fill('premier-autre');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByText(/ne sont pas identiques/)).toBeVisible();
  await page.locator('#ws-password2').fill('premier-mot-de-passe');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();

  // La base n'a pas l'en-tête d'une base SQLite en clair.
  expect(readFileSync(join(dir, 'workspace.sqlite')).subarray(0, 16).toString('latin1')).not.toBe('SQLite format 3\0');

  await nav(page, 'Coffre des secrets');
  const panel = page.locator('[data-encryption-panel]');
  await expect(panel.getByText('Base chiffrée')).toBeVisible();
  await expect(panel.getByText('Mot de passe choisi')).toBeVisible();
  await panel.getByLabel('Mot de passe actuel').fill('pas-le-bon-mot');
  await panel.getByLabel('Nouveau mot de passe').fill('second-mot-de-passe');
  await panel.getByLabel('Confirmer le mot de passe').fill('second-mot-de-passe');
  await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(panel.getByRole('alert')).toContainText('inexact');
  await panel.getByLabel('Mot de passe actuel').fill('premier-mot-de-passe');
  await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(page.getByText('Mot de passe de l’espace changé.')).toBeVisible();
  await shot(page, 'sec01-chiffrement-reglages');
  await app.close();

  // Autre poste : réglages vierges, même dossier d'espace.
  const autre = sandbox();
  ({ app, page } = await launch(autre));
  await page.getByPlaceholder('Chemin d’un espace existant').fill(dir);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const prompt = page.locator('[data-workspace-key-prompt]');
  await expect(prompt).toBeVisible();
  await prompt.getByLabel('Mot de passe de l’espace').fill('premier-mot-de-passe');
  await prompt.getByRole('button', { name: 'Ouvrir l’espace' }).click();
  await expect(page.getByText('Ce mot de passe n’ouvre pas cet espace', { exact: false })).toBeVisible();
  await expect(prompt).toBeVisible();
  await shot(page, 'sec01-chiffrement-autre-poste');
  await prompt.getByLabel('Mot de passe de l’espace').fill('second-mot-de-passe');
  await prompt.getByRole('button', { name: 'Ouvrir l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  await app.close();

  // Relance sur ce poste : la clé y est gardée, l'espace se rouvre sans mot de passe.
  ({ app, page } = await launch(autre));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  await app.close();
});
