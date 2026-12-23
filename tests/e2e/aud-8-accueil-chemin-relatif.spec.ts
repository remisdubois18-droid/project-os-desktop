/**
 * AUD-8 — accueil : un dossier saisi sans chemin complet (« Mon espace », « dossier/espace ») est refusé avec une phrase claire, à la
 * création comme à l’ouverture ; rien n’est créé dans le dossier de travail de l’application. Parcours à l’écran, application
 * Electron réelle. Rien n’est vu par une personne.
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('accueil : un dossier relatif est expliqué, rien n’est créé', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const dedans = join(process.cwd(), 'aud8-relatif-essai');
  await page.getByLabel('Nom de l’Espace de travail').fill('Relatif');
  await page.getByLabel('Dossier de l’Espace de travail').fill('aud8-relatif-essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // UX-N04 (C5) : l'erreur de la création est sous son champ, et le curseur y revient.
  await expect(page.locator('.field-error[role="alert"]').filter({ hasText: 'chemin complet' })).toBeVisible();
  await expect(page.getByLabel('Dossier de l’Espace de travail')).toBeFocused();
  expect(existsSync(dedans)).toBe(false);
  await page.getByPlaceholder('Chemin d’un Espace de travail existant').fill('dossier/espace');
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.locator('[role="alert"]:not(.field-error)').filter({ hasText: 'chemin complet' })).toBeVisible();
  // Chemin complet : la création réussit.
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Relatif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Relatif');
  await app.close();
});
