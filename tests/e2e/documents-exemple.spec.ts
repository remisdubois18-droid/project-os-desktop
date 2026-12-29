/**
 * Demande D-1 — document géré avec une méthode d'exemple (méthode simple + type « Document » d'exemple, importée
 * explicitement : le cycle documentaire proposé n'est dans aucune méthode fournie tant qu'un humain ne l'a pas
 * validé). Modèle importé et relié, document généré pour le projet, statut par le workflow du type, relance.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { ajouterDocument } from './helpers/documents';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, file) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  }, path);
}

test('méthode d’exemple documentaire : modèle, génération et statut d’un document', async () => {
  const s = sandbox();
  const template = writeDocx(
    join(s.root, 'Compte rendu de lancement.docx'),
    [p('Projet : {{projet}}'), p('Rédacteur : {{redacteur}}'), '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/></w:sectPr>'].join(''),
    'Référence {{reference}}',
  );
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Documents');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Documents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Documents');
  await page.evaluate(async (definition) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.importDefinition', { definition });
    if (!r.ok) throw new Error(r.error.message);
  }, documentsSimpleMethod());
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /exemple documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple — exemple documentaire, version 1.0.0.')).toBeVisible();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');

  // Modèle rattaché à la méthode fournie et à son type « Document ».
  const dialog = page.getByRole('dialog');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (1.0.0)' });
  await expect(dialog.getByLabel('Type de document')).toHaveValue('document');
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Compte rendu de lancement"]');
  await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
  await tpl.getByLabel('Donnée pour « redacteur »').selectOption({ label: 'Document — Rédacteur' });
  await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // Génération pour le projet : le document suit le cycle documentaire d'exemple de la méthode.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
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
  await fermerFiche(dialog);
  await expect(doc.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await app.close();

  // Relance : document, version et statut conservés.
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="DOC-1"]').click();
  const again = page.locator('.documents-document[data-document-ref="DOC-1"]');
  await expect(again.locator('.documents-header')).toContainText('Version 1');
  await expect(again.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await app.close();
});
