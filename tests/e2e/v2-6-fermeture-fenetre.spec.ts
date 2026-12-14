/**
 * V2-6 (D-9 d’AUD-8) — fermeture de la fenêtre avec une saisie non enregistrée hors Studio (assistant « Nouveau projet ») :
 * la question « Quitter sans enregistrer ? » est posée, « Continuer la saisie » garde la fenêtre et la saisie, « Abandonner les
 * modifications » la ferme tout de suite ; sans saisie modifiée, la fenêtre se ferme directement. Electron réel ; rien n’est vu
 * par une personne.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, reglerRappels } from './app';

const closeMainWindow = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());

test('fermer la fenêtre avec un assistant modifié pose la question ; rien n’est perdu', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await reglerRappels(page, { background: false }); // EP-14 : la croix ferme (sinon elle cache la fenêtre)
  await page.getByLabel('Nom de l’espace').fill('Fermeture');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Fermeture'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Fermeture');
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  const ask = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await wizard.getByLabel('Nom du projet').fill('Projet fermeture');

  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(ask).toBeHidden();
  await expect(wizard.getByLabel('Nom du projet')).toHaveValue('Projet fermeture');
  expect(page.isClosed()).toBe(false);

  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  const closed = page.waitForEvent('close', { timeout: 2500 });
  await ask.getByRole('button', { name: 'Abandonner les modifications' }).click().catch(() => undefined);
  await closed; // moins de 2,5 s : la réponse est reçue, ce n’est pas le délai de 3 s
  await app.close().catch(() => undefined);
});

test('fermer la fenêtre avec « Personnaliser le menu » modifié pose la question', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await reglerRappels(page, { background: false }); // EP-14 : la croix ferme (sinon elle cache la fenêtre)
  await page.getByLabel('Nom de l’espace').fill('Fermeture menu');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'FermetureMenu'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Fermeture menu');
  const dialogue = page.getByRole('dialog', { name: 'Personnaliser le menu' });
  const ask = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

  // Sans modification : la fenêtre se ferme directement (essai sur un second lancement plus bas) ; ici, une saisie.
  await page.getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialogue.getByLabel('Nom du groupe').first().fill('Groupe non enregistré');
  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(dialogue.getByLabel('Nom du groupe').first()).toHaveValue('Groupe non enregistré');
  expect(page.isClosed()).toBe(false);

  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  const closed = page.waitForEvent('close', { timeout: 2500 });
  await ask.getByRole('button', { name: 'Abandonner les modifications' }).click().catch(() => undefined);
  await closed;
  await app.close().catch(() => undefined);
});
