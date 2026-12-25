/**
 * Relecture des réunions, dans l'application assemblée : une saisie de séance retapée après un changement d'étape ne perd pas la première,
 * une note privée pas encore enregistrée est retrouvée, et quitter un point en cours de saisie pose la question.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

test('notes retapées après un changement d’étape, note privée retrouvée, point commencé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace saisie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace saisie'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const dialog = page.getByRole('dialog');

  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité');
  await dialog.locator('#meetings-date').fill('2035-02-02');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const m = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  const step = (name: string | RegExp) => m.getByRole('tab', { name }).click();

  // 1. Un point commencé et pas ajouté : la question, puis la saisie reste.
  await m.getByLabel('Nouveau point').fill('Budget');
  await step('Tenue');
  await dialog.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(m.getByLabel('Nouveau point')).toHaveValue('Budget');
  await m.getByRole('button', { name: 'Ajouter le point' }).click();
  await expect(m.locator('.meetings-agenda > li')).toHaveCount(1);

  // 2. Notes générales : tapées, quittées, retapées sans répondre au bandeau, quittées encore. Aucune question : elles sont gardées.
  await step('Tenue');
  const general = m.locator('#meetings-general-notes');
  await general.fill('Première remarque.');
  const privateNote = m.locator('[data-private-notes="general"]');
  await privateNote.locator('textarea').fill('Rappeler le prestataire.');
  await step(/^Préparation/);
  await expect(dialog).toBeHidden();
  await step('Tenue');
  const block = m.locator('section', { has: page.locator('#meetings-general-notes') });
  const restore = block.getByRole('button', { name: 'Reprendre la saisie' });
  await expect(restore).toHaveCount(2);
  await general.fill('Seconde remarque.');
  await step(/^Préparation/);
  await step('Tenue');
  await restore.first().click();
  await expect(general).toHaveValue('Première remarque.\nSeconde remarque.');

  // 3. La note privée est retrouvée aussi, à part.
  await privateNote.getByRole('button', { name: 'Reprendre la saisie' }).click();
  await expect(privateNote.locator('textarea')).toHaveValue('Rappeler le prestataire.');
  await privateNote.getByRole('button', { name: 'Enregistrer la note privée' }).click();
  await expect(privateNote.getByRole('button', { name: 'Enregistrer la note privée' })).toBeDisabled();
  await app.close();
});
