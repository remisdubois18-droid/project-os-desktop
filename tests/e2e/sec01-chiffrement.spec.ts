/**
 * SEC-01 (audit du 2026-12-11), décision D-315 : chiffrement des données de l'espace, parcours sur l'application construite.
 * 1. Claire crée un espace avec son mot de passe : la base `workspace.sqlite` n'est pas une base SQLite lisible en clair.
 * 2. Rubrique « Protection et mots de passe » : base chiffrée, mot de passe choisi ; un mauvais mot de passe actuel est refusé, le bon
 *    permet de le changer.
 * 3. Autre poste (réglages vierges, même dossier) : l'ouverture demande le mot de passe de l'espace ; l'ancien est refusé,
 *    le nouveau ouvre l'espace. Case « Se souvenir sur ce poste » décochée par défaut : relancé, le mot de passe est
 *    redemandé ; cochée, l'espace se rouvre sans rien demander ; « Oublier ce poste » le fait redemander.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const nav = (page: Page, name: string) => rubrique(page, name);

test('espace chiffré : base illisible, mot de passe changé, ouverture sur un autre poste avec le mot de passe', async () => {
  const s = sandbox();
  const dir = join(s.workspaces, 'chiffre');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace chiffré');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  // Mot de passe trop court puis confirmation différente : refusés à l'écran, rien n'est créé.
  await page.locator('#ws-password').fill('court');
  await page.locator('#ws-password2').fill('court');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // Contrôle du navigateur (12 caractères au moins, D-396) : le formulaire n'est pas envoyé.
  await expect(page.locator('#ws-password:invalid')).toHaveCount(1);
  await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
  await page.locator('#ws-password').fill('premier-mot-de-passe');
  await page.locator('#ws-password2').fill('premier-autre');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByText(/ne sont pas identiques/)).toBeVisible();
  await page.locator('#ws-password2').fill('premier-mot-de-passe');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();

  // La base n'a pas l'en-tête d'une base SQLite en clair.
  expect(readFileSync(join(dir, 'workspace.sqlite')).subarray(0, 16).toString('latin1')).not.toBe('SQLite format 3\0');

  await nav(page, 'Protection et mots de passe');
  const panel = page.locator('[data-encryption-panel]');
  await expect(panel.getByText('Données des projets chiffrées')).toBeVisible();
  // SEC-N03 : ce que le mot de passe protège, et ce qu'il ne protège pas, dit à l'écran.
  await expect(panel.getByText('Certains fichiers restent lisibles')).toBeVisible();
  await expect(panel.locator('[data-protection-scope]')).toContainText('Il ne chiffre pas tous les fichiers');
  await expect(panel.locator('[data-protection-scope]')).toContainText('BitLocker');
  await expect(panel.getByText('Mot de passe choisi')).toBeVisible();
  await panel.getByLabel('Mot de passe actuel').fill('pas-le-bon-mot');
  await panel.getByLabel('Nouveau mot de passe').fill('second-mot-de-passe');
  await panel.getByLabel('Confirmer le mot de passe').fill('second-mot-de-passe');
  await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(panel.getByRole('alert')).toContainText('inexact');
  await panel.getByLabel('Mot de passe actuel').fill('premier-mot-de-passe');
  await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(page.getByText('Mot de passe de l’Espace de travail changé.')).toBeVisible();
  await shot(page, 'sec01-chiffrement-reglages');
  await app.close();

  // Autre poste : réglages vierges, même dossier d'espace.
  const autre = sandbox();
  ({ app, page } = await launch(autre));
  await page.getByPlaceholder('Chemin d’un Espace de travail existant').fill(dir);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const prompt = page.locator('[data-workspace-key-prompt]');
  await expect(prompt).toBeVisible();
  await prompt.getByLabel('Mot de passe de l’Espace de travail').fill('premier-mot-de-passe');
  await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await expect(page.getByText('Ce mot de passe n’ouvre pas cet Espace de travail', { exact: false })).toBeVisible();
  await expect(prompt).toBeVisible();
  await shot(page, 'sec01-chiffrement-autre-poste');
  await prompt.getByLabel('Mot de passe de l’Espace de travail').fill('second-mot-de-passe');
  // Case « Se souvenir sur ce poste » décochée par défaut (poste prêté) : rien n'est gardé ici.
  await expect(prompt.getByLabel('Se souvenir sur ce poste')).not.toBeChecked();
  await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  await nav(page, 'Protection et mots de passe');
  await expect(page.locator('[data-remember-station]').getByText('Mot de passe à chaque ouverture')).toBeVisible();
  await app.close();

  // Relance : comme KeePass, le mot de passe est redemandé ; cette fois la case est cochée.
  ({ app, page } = await launch(autre));
  await expect(page.locator('[data-workspace-key-prompt]')).toBeVisible();
  // D-373 : la demande du mot de passe est le cas normal, sans bandeau d'échec de réouverture.
  await expect(page.getByText('Le dernier Espace de travail utilisé n’a pas pu être rouvert.')).toHaveCount(0);
  await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill('second-mot-de-passe');
  await page.locator('[data-workspace-key-prompt]').getByLabel('Se souvenir sur ce poste').check();
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  await app.close();

  // Relance : le poste se souvient, l'espace se rouvre sans rien demander ; puis « Oublier ce poste ».
  ({ app, page } = await launch(autre));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');
  await nav(page, 'Protection et mots de passe');
  const station = page.locator('[data-remember-station]');
  await expect(station.getByText('Se souvient de l’Espace de travail')).toBeVisible();
  // Oublier exige le mot de passe (vérifie qu'on le connaît encore).
  await station.getByLabel('Mot de passe, pour ce poste').fill('mauvais-mot-de-passe');
  await station.getByRole('button', { name: 'Oublier ce poste' }).click();
  await expect(station.getByRole('alert')).toContainText('n’ouvre pas cet Espace de travail');
  await station.getByLabel('Mot de passe, pour ce poste').fill('second-mot-de-passe');
  await station.getByRole('button', { name: 'Oublier ce poste' }).click();
  await expect(page.getByText('Ce poste a oublié l’Espace de travail', { exact: false })).toBeVisible();
  await expect(station.getByText('Mot de passe à chaque ouverture')).toBeVisible();
  await shot(page, 'sec01-chiffrement-oublier-poste');
  await app.close();

  // Relance après l'oubli : le mot de passe est de nouveau demandé.
  ({ app, page } = await launch(autre));
  await expect(page.locator('[data-workspace-key-prompt]')).toBeVisible();
  await app.close();
});
