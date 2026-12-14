/**
 * W4-6 (D-222), observation de W3-1 : « Créer le projet » grisé sans nom dit pourquoi (aide du champ, bouton relié par
 * `aria-describedby`) ; l’aide disparaît dès qu’un nom est saisi. Les assistants de création sont joués par l’écran.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { fenetre } from './helpers/w3-1-ecran';

test('W4-6 : « Créer le projet » sans nom dit pourquoi, puis redevient actif avec un nom', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app);
  await page.getByLabel('Nom de l’espace').fill('Espace boutons');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace boutons'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace boutons');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  const creer = page.getByRole('button', { name: 'Créer le projet' });
  await expect(creer).toBeDisabled();
  await expect(creer).toHaveAccessibleDescription('Donnez un nom au projet pour pouvoir le créer.');
  await expect(page.getByText('Donnez un nom au projet pour pouvoir le créer.')).toBeVisible();
  await page.getByLabel('Nom du projet').fill('Projet nommé');
  await expect(creer).toBeEnabled();
  await expect(page.getByText('Donnez un nom au projet pour pouvoir le créer.')).toHaveCount(0);
  await app.close();
});
