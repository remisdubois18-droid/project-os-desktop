/**
 * Demande D-1 — document géré avec la méthode simple fournie (type « Document » d'exemple) : l'étape documentaire du
 * parcours 1 sans passer par le Studio. Modèle importé et relié, document généré pour le projet, statut par le
 * workflow du type, conservation après relance.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, file) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  }, path);
}

test('méthode simple fournie : modèle, génération et statut d’un document', async () => {
  const s = sandbox();
  const template = writeDocx(
    join(s.root, 'Compte rendu de lancement.docx'),
    [p('Projet : {{projet}}'), p('Rédacteur : {{redacteur}}'), '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/></w:sectPr>'].join(''),
    'Référence {{reference}}',
  );
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Documents');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Documents'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple · v1.5.0')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Documents', exact: true })).toBeVisible();

  // Modèle rattaché à la méthode fournie et à son type « Document ».
  const dialog = page.getByRole('dialog');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple (1.5.0)' });
  await expect(dialog.getByLabel('Type de document')).toHaveValue('document');
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Compte rendu de lancement"]');
  await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
  await tpl.getByLabel('Donnée pour « redacteur »').selectOption({ label: 'Document — Rédacteur' });
  await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
  await tpl.getByRole('button', { name: 'Enregistrer les correspondances' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Toutes les correspondances sont valides pour la méthode builtin.simple 1.5.0');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // Génération pour le projet : le document suit le cycle documentaire d'exemple de la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await page.getByRole('button', { name: 'Générer un document' }).click();
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="DOC-1"]');
  await expect(doc.locator('.documents-header')).toContainText('En rédaction');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await expect(doc.locator('.documents-missing')).toContainText('Document — Rédacteur');
  // Statut par le workflow d'exemple du type (fiche du noyau).
  await doc.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'À valider' }).click();
  await expect(dialog.locator('.badge[data-state="a_valider"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(doc.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await app.close();

  // Relance : document, version et statut conservés.
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await page.locator('.documents-row[data-item-ref="DOC-1"]').click();
  const again = page.locator('.documents-document[data-document-ref="DOC-1"]');
  await expect(again.locator('.documents-header')).toContainText('Version 1');
  await expect(again.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await app.close();
});
