/**
 * D-622 à D-625 — créer ses modèles depuis l'accueil du Studio, dans l'application assemblée : Word (données placées, publié, généré dans
 * un projet), Excel et PowerPoint (publiés), message (proposé dans le projet), reprise après une fermeture sans enregistrer.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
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
  await rubrique(page, 'Créer');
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
  await expect(page.getByRole('heading', { name: 'Que voulez-vous créer ?', level: 1 })).toBeVisible();

  // Word : une donnée placée au curseur, enregistrée, puis publiée d'ici.
  await creer(page, 'docx', 'Fiche maison', 'Page vide');
  await page.locator('.page-input p').last().click();
  await page.keyboard.type('Projet : ');
  await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).click();
  await expect(page.locator('.page-input')).toContainText('Projet : {{projet_nom}}');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Fiche maison"]')).toContainText('Publiée v1');

  // Excel et PowerPoint : point de départ déjà relié, publié en un clic.
  for (const [carte, nom, depart] of [['xlsx', 'Suivi maison', 'Tableau de suivi'], ['pptx', 'Point maison', 'Point d’avancement']] as const) {
    await creer(page, carte, nom, depart);
    await page.getByTestId('template-publish').click();
    await expect(page.locator(`button[data-template="${nom}"]`)).toContainText('Publiée v1');
  }

  // Message : écrit une fois, proposé dans le projet.
  await rubrique(page, 'Créer');
  await page.locator('main [data-create="message"]').click();
  await page.getByLabel(/^Nom du modèle/).fill('Point du lundi');
  await page.getByRole('button', { name: 'Créer et écrire' }).click();
  await page.getByLabel('Objet', { exact: true }).fill('Point : ');
  await page.getByRole('button', { name: 'Placer : Projet', exact: true }).click();
  await expect(page.getByLabel('Objet', { exact: true })).toHaveValue('Point : {{projet}}');
  await page.getByLabel('Message', { exact: true }).fill('Bonjour');
  await expect(page.getByTestId('message-preview')).toContainText('Point : Projet d’exemple');
  await page.getByRole('button', { name: 'Enregistrer et terminer' }).click();
  await expect(page.locator('[data-message="Point du lundi"]')).toContainText('Point : [Projet]');

  // L'accueil les reprend, le plus récent d'abord.
  await rubrique(page, 'Créer');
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
