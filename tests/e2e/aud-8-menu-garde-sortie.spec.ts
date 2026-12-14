/**
 * AUD-8 — « Personnaliser le menu » : fermer (Échap, « Annuler », la croix, le fond) une saisie non enregistrée demande « Quitter sans
 * enregistrer ? » ; « Continuer la saisie » garde tout, « Abandonner les modifications » ferme sans rien écrire, « Enregistrer et
 * fermer » enregistre. Sans modification, la fenêtre se ferme tout de suite. Parcours à l’écran (Electron réel), clavier compris.
 * Rien n’est vu par une personne.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('menu : une saisie non enregistrée est gardée par « Quitter sans enregistrer ? »', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Menu garde');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'MenuGarde'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Menu garde');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const ouvrir = page.getByRole('button', { name: 'Personnaliser le menu' });
  const dialogue = page.getByRole('dialog', { name: 'Personnaliser le menu' });
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

  // Sans modification : Échap ferme tout de suite, le focus revient au déclencheur.
  await ouvrir.click();
  await expect(dialogue).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogue).toBeHidden();
  await expect(garde).toHaveCount(0);
  await expect(ouvrir).toBeFocused();

  // Avec une modification : Échap demande, « Continuer la saisie » garde la saisie.
  await ouvrir.click();
  const nom = dialogue.getByLabel('Nom du groupe').first();
  await nom.fill('Mon groupe modifié');
  await page.keyboard.press('Escape');
  await expect(garde).toBeVisible();
  await expect(garde.getByRole('button', { name: 'Continuer la saisie' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(garde).toBeHidden();
  await expect(dialogue).toBeVisible();
  await expect(nom).toHaveValue('Mon groupe modifié');

  // « Annuler » demande aussi ; « Abandonner les modifications » ferme sans rien écrire.
  await dialogue.getByRole('button', { name: 'Annuler' }).click();
  await expect(garde).toBeVisible();
  await garde.getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(dialogue).toBeHidden();
  await expect(nav).not.toContainText('Mon groupe modifié');
  await expect(page.getByText('Menu enregistré')).toHaveCount(0);

  // « Enregistrer et fermer » enregistre puis ferme.
  await ouvrir.click();
  await dialogue.getByLabel('Nom du groupe').first().fill('Mon groupe enregistré');
  await dialogue.getByRole('button', { name: '×' }).or(dialogue.getByRole('button', { name: 'Fermer' })).first().click();
  await expect(garde).toBeVisible();
  await garde.getByRole('button', { name: 'Enregistrer et fermer' }).click();
  await expect(dialogue).toBeHidden();
  await expect(page.getByText('Menu enregistré')).toBeVisible();
  await expect(nav).toContainText('Mon groupe enregistré');
  await app.close();
});
