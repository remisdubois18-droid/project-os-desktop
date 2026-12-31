/**
 * D-622 à D-625 — créer ses modèles depuis l'accueil du Studio, dans l'application assemblée : Word (données placées, publié, généré dans
 * un projet, avec en-tête, pied de page et logo), Excel et PowerPoint (publiés, avec image et logo), message (proposé dans le projet), reprise après une fermeture sans enregistrer.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { launch, sandbox } from './app';
import { nouveauProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );

async function creer(page: Page, carte: string, nom: string, depart: string) {
  await rubrique(page, 'Modèles');
  await page.locator(`main [data-create="${carte}"]`).click();
  const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
  await fenetre.getByLabel(/^Nom du modèle/).fill(nom);
  await fenetre.getByRole('radio', { name: new RegExp(`^${depart}`) }).check();
  // La méthode du projet est déjà choisie, avec son type de document.
  await expect(fenetre.getByLabel('Type de document')).not.toHaveValue('');
  await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByTestId('template-editor').getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

test('Studio : créer, publier et utiliser ses modèles', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace modèles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace modeles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Accueil des nouveaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  // Le Studio s'ouvre sur son accueil.
  await partie(page, 'Studio');
  await expect(page.getByRole('heading', { name: 'Modèles', level: 1 })).toBeVisible();

  // Word : une donnée placée au curseur, enregistrée, puis publiée d'ici.
  await creer(page, 'docx', 'Fiche maison', 'Page vide');
  await page.locator('.page-input p').last().click();
  await page.keyboard.type('Projet : ');
  await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).click();
  await expect(page.locator('.page-input')).toContainText('Projet : ‹Projet — Nom›');
  await expect(page.locator('.page-input')).not.toContainText('{{');
  // Au clavier, le nom se traverse et s'efface d'un coup.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('le ');
  await expect(page.locator('.page-input')).toContainText('Projet : le ‹Projet — Nom›');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('!');
  await expect(page.locator('.page-input')).toContainText('Projet : ‹Projet — Nom›!');
  await page.keyboard.press('Backspace');

  // En-tête (logo, donnée) et pied de page (numéro), autour de la page (D-678).
  const logo = join(s.root, 'logo.png');
  writeFileSync(logo, makePng(160, 60));
  await page.getByTestId('template-header-add').click();
  const entete = page.getByTestId('template-header');
  await entete.getByLabel('Logo de l’en-tête').setInputFiles(logo);
  await expect(entete.getByRole('img', { name: 'Logo' })).toBeVisible();
  await entete.getByLabel('En-tête, à droite').click();
  await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).click();
  await expect(entete.getByLabel('En-tête, à droite')).toHaveValue('‹Projet — Nom›');
  await page.getByTestId('template-footer-add').click();
  const pied = page.getByTestId('template-footer');
  await pied.getByLabel('Pied de page, au centre').fill('Document interne');
  await pied.getByLabel('Pied de page, à droite').click();
  await pied.getByRole('button', { name: /^Numéro de page/ }).click();
  await page.getByRole('menuitem', { name: 'Page … sur …' }).click();
  await expect(pied.getByLabel('Pied de page, à droite')).toHaveValue('Page ‹Numéro de page› sur ‹Nombre de pages›');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Fiche maison"]')).toContainText('Publiée v1');

  // Excel et PowerPoint : point de départ déjà relié, publié en un clic.
  for (const [carte, nom, depart] of [['xlsx', 'Suivi maison', 'Tableau de suivi'], ['pptx', 'Point maison', 'Point d’avancement']] as const) {
    await creer(page, carte, nom, depart);
    if (carte === 'pptx') {
      // Logo sur toutes les diapositives, image sur une nouvelle (D-676).
      await page.getByLabel('Logo de la présentation').setInputFiles(logo);
      await expect(page.getByTestId('template-logo').first()).toBeVisible();
      await page.getByTestId('template-add-slide').click();
      await page.getByRole('menuitem', { name: /^Image/ }).click();
      await page.getByLabel('Image de la diapositive', { exact: true }).setInputFiles(logo);
      await page.getByLabel('Description de l’image').fill('Plan du hall');
      await expect(page.getByTestId('template-deck').getByRole('img', { name: 'Plan du hall' })).toBeVisible();
      await page.getByRole('button', { name: 'Voir avec un vrai projet' }).click();
      await expect(page.getByTestId('template-pages').or(page.getByText('En attendant, voici le texte du document rempli.'))).toBeVisible({ timeout: 90_000 });
      await page.keyboard.press('Escape');
      await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
    }
    await page.getByTestId('template-publish').click();
    await expect(page.locator(`button[data-template="${nom}"]`)).toContainText('Publiée v1');
  }

  // Message : écrit une fois, proposé dans le projet.
  await rubrique(page, 'Modèles');
  await page.locator('main [data-create="message"]').click();
  await page.getByLabel(/^Nom du modèle/).fill('Point du lundi');
  await page.getByRole('button', { name: 'Créer et écrire' }).click();
  await page.getByLabel('Objet', { exact: true }).fill('Point : ');
  await page.getByRole('button', { name: 'Placer : Projet', exact: true }).click();
  await expect(page.getByLabel('Objet', { exact: true })).toHaveValue('Point : {{projet}}');
  await expect(page.getByLabel('Objet', { exact: true })).toBeFocused(); // le curseur y revient après la valeur placée ; écrire avant irait au mauvais endroit
  await page.getByLabel('Message', { exact: true }).fill('Bonjour');
  await expect(page.getByTestId('message-preview')).toContainText('Point : Projet d’exemple');
  await page.getByRole('button', { name: 'Enregistrer et terminer' }).click();
  await expect(page.locator('[data-message="Point du lundi"]')).toContainText('Point : [Projet]');

  // L'accueil les reprend, le plus récent d'abord.
  await rubrique(page, 'Modèles');
  await expect(page.locator('.studio-home-title')).toHaveText(['Point du lundi', 'Point maison', 'Suivi maison', 'Fiche maison']);

  // Dans le projet : le document généré porte le nom du projet, le message se copie.
  const [projet] = await api<{ id: string }[]>(page, 'projects.list', {});
  const modeles = await api<{ id: string; name: string }[]>(page, 'documents.listTemplates', {});
  const fait = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: projet!.id, templateId: modeles.find((m) => m.name === 'Fiche maison')!.id, title: 'Première fiche' });
  expect((await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: fait.document.item.id })).paragraphs.join('\n')).toContain('Projet : Accueil des nouveaux');
  await partie(page, 'Projet');
  await ongletProjet(page, 'Communications');
  await page.getByLabel('Partir d’un modèle').selectOption({ label: 'Point du lundi' });
  await page.getByRole('button', { name: 'Ajouter ce modèle' }).click();
  await expect(page.getByLabel('Objet', { exact: true })).toHaveValue('Point : {{projet}}');

  // La mise en page de l'aperçu se demande d'un bouton ; sans LibreOffice, l'aide et le texte la remplacent (D-675).
  await rubrique(page, 'Modèles de documents');
  await page.locator('button[data-template="Fiche maison"]').click();
  await page.getByTestId('template-see-pages').click();
  await expect(page.getByTestId('template-pages').or(page.getByText('En attendant, voici le texte du document rempli.'))).toBeVisible({ timeout: 90_000 });

  // Une version publiée se modifie dans un nouveau brouillon ; la publiée reste.
  await rubrique(page, 'Modèles de documents');
  await page.locator('button[data-template="Fiche maison"]').click();
  await page.getByTestId('template-write').click();
  await page.locator('.page-input p').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(' (suite)');
  await page.getByTestId('template-finish').click();
  await expect(page.locator('button[data-template="Fiche maison"]')).toContainText('Brouillon v2');
  await expect(page.locator('button[data-template="Fiche maison"]')).toContainText('Publiée v1');
  await app.close();
});
