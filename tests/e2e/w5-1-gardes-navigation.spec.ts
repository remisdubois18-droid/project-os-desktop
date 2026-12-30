/**
 * W5-1 (D-222, Demande W4-4-D1) — quitter un écran avec une saisie non enregistrée : la garde de sortie du cadre passe par la
 * fenêtre de l'application (boutons en français), jamais par la boîte du système (`page.on('dialog')` fait échouer l'essai).
 * Rien ne change d'écran avant la réponse ; « Continuer la saisie » et Échap laissent l'écran et la saisie intacts ; une
 * seule fenêtre même si l'on clique deux fois sur une entrée du menu. Application assemblée (Electron réel, Linux).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';

test('changer d’écran avec une saisie non enregistrée : fenêtre de l’application, aucune boîte du système', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });

  await page.getByLabel('Nom de l’Espace de travail').fill('Gardes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Gardes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Gardes');
  await nouveauProjet(page);
  await page.getByRole('dialog', { name: /Nouveau projet/ }).getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('dialog', { name: /Nouveau projet/ }).getByLabel('Nom du projet').fill('Projet gardé');
  await page.getByRole('dialog', { name: /Nouveau projet/ }).getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Fiche projet');
  const nom = page.getByLabel('Nom du projet');
  await nom.fill('Nom non enregistré');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();

  // D-348 : le départ vers « Ma journée » (barre des parties), où « Mon travail » est l'écran d'arrivée.
  const menu = page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Ma journée', exact: true });
  const FENETRE = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

  // Deux clics sur l'entrée : une seule fenêtre ; rien ne change avant la réponse.
  await menu.dispatchEvent('click');
  await menu.dispatchEvent('click');
  await expect(FENETRE).toHaveCount(1);
  await expect(FENETRE).toContainText('Des modifications ne sont pas enregistrées. Que souhaitez-vous faire ?');
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toHaveCount(0);

  // Échap = continuer : l'écran et la saisie restent.
  await page.keyboard.press('Escape');
  await expect(FENETRE).toBeHidden();
  await expect(nom).toHaveValue('Nom non enregistré');
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toHaveCount(0);

  // « Continuer la saisie » : idem.
  await menu.click();
  await FENETRE.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(FENETRE).toBeHidden();
  await expect(nom).toHaveValue('Nom non enregistré');

  // « Quitter sans enregistrer » : on part, rien n'est gardé.
  await menu.click();
  await FENETRE.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  const travail = page.getByRole('heading', { name: 'Mon travail', exact: true });
  await expect(travail).toBeVisible();

  // « Enregistrer et quitter » (D-1298) : un nom vide garde sur la fiche ; un nom écrit est enregistré, puis on part.
  await ouvrirProjet(page, 'Projet gardé');
  await ongletProjet(page, 'Fiche projet');
  await expect(nom).toHaveValue('Projet gardé');
  await nom.fill('');
  await menu.click();
  await FENETRE.getByRole('button', { name: 'Enregistrer et quitter' }).click();
  await expect(FENETRE).toBeHidden();
  await expect(travail).toHaveCount(0);
  await expect(nom).toBeFocused();
  await nom.fill('Projet renommé');
  await menu.click();
  await FENETRE.getByRole('button', { name: 'Enregistrer et quitter' }).click();
  await expect(travail).toBeVisible();
  await ouvrirProjet(page, 'Projet renommé');
  await ongletProjet(page, 'Fiche projet');
  await expect(nom).toHaveValue('Projet renommé');

  expect(natives, 'aucune boîte du système').toEqual([]);
  await app.close();
});
