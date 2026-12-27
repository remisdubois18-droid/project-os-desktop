/**
 * Images `img-*` de la création de modèles (`docs/guide/08-documents-modeles.md`) : un modèle Word et un message en cours d'écriture,
 * puis l'accueil « Créer » qui les reprend.
 */
import { expect, test } from '@playwright/test';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { creerMesProjets, jour, reposer } from './helpers/guide-exemple';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

test('images du guide : créer un modèle Word, un message, accueil du Studio', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    await appelPont(page, 'projects.create', { name: 'Refonte du site', code: 'SITE', methodKey: 'builtin.simple', fields: { date_debut: jour(-20), date_fin: jour(90) } });

    await rubrique(page, 'Créer');
    await page.locator('main [data-create="docx"]').click();
    const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
    await fenetre.getByLabel(/^Nom du modèle/).fill('Note de lancement');
    await fenetre.getByRole('radio', { name: /^Page vide/ }).check();
    await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
    await page.locator('.page-input p').last().click();
    await page.keyboard.type('Cette note présente le projet ');
    await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).click();
    await expect(page.locator('.page-input')).toContainText('le projet ‹Projet — Nom›');
    await page.keyboard.type(' et ses premières actions.');
    await page.keyboard.press('Control+s');
    await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
    await reposer(page);
    await photoGuide(page, 'img-modele-word');
    await page.getByTestId('template-publish').click();
    await expect(page.locator('button[data-template="Note de lancement"]')).toContainText('Publiée v1');

    await rubrique(page, 'Créer');
    await page.locator('main [data-create="message"]').click();
    await page.getByLabel(/^Nom du modèle/).fill('Point du lundi');
    await page.getByRole('button', { name: 'Créer et écrire' }).click();
    await page.getByLabel('Objet', { exact: true }).fill('Point de la semaine : ');
    await page.getByRole('button', { name: 'Placer : Projet', exact: true }).click();
    await page.getByLabel('Message', { exact: true }).fill('Bonjour,\n\nVoici où nous en sommes cette semaine.\n\nBonne journée');
    await expect(page.getByTestId('message-preview')).toContainText('Voici où nous en sommes');
    await reposer(page);
    await photoGuide(page, 'img-modele-message');
    await page.getByRole('button', { name: 'Enregistrer et terminer' }).click();
    await expect(page.locator('[data-message="Point du lundi"]')).toBeVisible();

    await rubrique(page, 'Créer');
    await expect(page.locator('.studio-home-title')).toHaveText(['Point du lundi', 'Note de lancement']);
    await reposer(page);
    await photoGuide(page, 'img-creer');
  } finally {
    await app.close();
  }
});
