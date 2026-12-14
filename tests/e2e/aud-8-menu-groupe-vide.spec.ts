/**
 * AUD-8 — « Personnaliser le menu » : un groupe sans nom est expliqué à côté du champ (« Donnez un nom à ce groupe. »), le
 * focus y va, rien n’est envoyé ; le message vague « Paramètres invalides. » du serveur n’arrive jamais à l’écran.
 * Parcours à l’écran, application Electron réelle. Rien n’est vu par une personne.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('menu : un groupe sans nom est expliqué à côté du champ, rien n’est enregistré', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Menu groupe vide');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'MenuGroupeVide'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Menu groupe vide');
  await page.getByRole('button', { name: 'Personnaliser le menu' }).click();
  const dialogue = page.getByRole('dialog', { name: 'Personnaliser le menu' });
  const nom = dialogue.getByLabel('Nom du groupe').first();
  await nom.fill('   ');
  await dialogue.getByRole('button', { name: 'Enregistrer le menu' }).click();
  await expect(dialogue.getByText('Donnez un nom à ce groupe.')).toBeVisible();
  await expect(nom).toBeFocused();
  await expect(page.getByText('Paramètres invalides.')).toHaveCount(0);
  await expect(page.getByText('Menu enregistré')).toHaveCount(0);
  // Un nom donné : l’erreur disparaît et le menu s’enregistre.
  await nom.fill('Mon travail du jour');
  await expect(dialogue.getByText('Donnez un nom à ce groupe.')).toHaveCount(0);
  await dialogue.getByRole('button', { name: 'Enregistrer le menu' }).click();
  await expect(page.getByText('Menu enregistré')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' })).toContainText('Mon travail du jour');
  await app.close();
});
