/**
 * Chantier L, mission 4, part de L dans FMT-6 — message `.eml` importé comme pièce d'un projet, depuis l'application
 * assemblée : document géré, « Aperçu du texte » de sa version (en-têtes, texte, pièces jointes listées) ; écran
 * « Types de fichiers lus » fidèle à la matrice. Planning trop long : coupure annoncée en tête de l'aperçu (MC14-L-3).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('message .eml importé comme pièce : « Aperçu du texte » de la version (formats:msg:preview)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace pièces');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace pièces'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'message.eml'), title: 'Message du comité' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.documents-preview')).toContainText('Objet : Compte rendu du comité');
  await expect(dialog.locator('.documents-preview')).toContainText('Le comité a validé la phase 2.');
  await expect(dialog.locator('.documents-preview')).toContainText('Pièces jointes (jamais ouvertes) : compte-rendu.pdf');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();

  await rubrique(nav, 'Types de fichiers lus');
  await expect(page.locator('.documents-formats-tech tr[data-format="msg"] td[data-operation="preview"]')).toHaveText('couvert F1');
  await app.close();
});

test('planning MPX trop long importé comme pièce : coupure annoncée en tête de l’aperçu (MC14-L-3)', async () => {
  const s = sandbox();
  const lines = ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Planning long', '60,Nom', '61,1'];
  for (let i = 0; i < 20_001; i++) lines.push(`70,t${i}`);
  const file = join(mkdtempSync(join(s.userData, '..', 'mpx-')), 'long.mpx');
  writeFileSync(file, lines.join('\r\n'), 'latin1');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace planning');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace planning'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: file, title: 'Planning long' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
  const dialog = page.getByRole('dialog');
  // Annonce visible au-dessus du texte, avant les 20 000 lignes montrées.
  await expect(dialog.getByRole('status')).toHaveText(/^Aperçu tronqué \(Tâches : 20\s000 premières lignes sur 20\s001\)\.$/);
  await expect(dialog.locator('.documents-preview p').nth(1)).toHaveText('Projet : Planning long');
  await expect(dialog.locator('.documents-preview p').last()).toHaveText(/^Aperçu tronqué/);
  await app.close();
});

test('planning coupé par la lecture partagée de R : coupure annoncée dans le bandeau d’aperçu (MC15-L-1, MC16-R-1)', async () => {
  const s = sandbox();
  const file = join(mkdtempSync(join(s.userData, '..', 'mpx-')), 'nom-long.mpx');
  writeFileSync(file, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Planning coupé', '60,Nom', '61,1', `70,${'n'.repeat(100_001)}`, '70,Recette'].join('\r\n'), 'latin1');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace planning coupé');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace planning coupé'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: file, title: 'Planning coupé' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('status')).toHaveText(/^Aperçu tronqué \(lecture : Ligne 5 : valeur de 100\D?001 caractères.*coupée à la lecture\)\.$/u);
  await expect(dialog.locator('.documents-preview p').nth(2)).toHaveText('Tâches (2 lues)');
  await app.close();
});

test('planning MPX importé comme pièce : « Exporter en XML de projet… » écrit un fichier relu par la lecture de R (formats:mpp:export)', async () => {
  const s = sandbox();
  const target = join(mkdtempSync(join(s.userData, '..', 'export-')), 'Planning v1.xml');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace export');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace export'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'planning.mpx'), title: 'Planning' });
  await stubSaveDialog(app, target);

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en XML de projet…' }).click();
  await expect(page.getByText(/Version 1 exportée en XML de projet \(2 tâches, 1 ressource\)/)).toBeVisible();
  const xml = readFileSync(target, 'utf8');
  expect(xml).toContain('<Project xmlns="http://schemas.microsoft.com/project">');
  expect(xml).toContain('<Name>Étude préalable</Name>');
  await expect(doc.locator('tr[data-version]')).toHaveCount(1);
  // Fichier existant choisi dans la fenêtre d'enregistrement : remplacement confirmé (R-41), transmis au module (MC18-L-3).
  writeFileSync(target, 'ancien contenu');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en XML de projet…' }).click();
  await expect(page.getByText(/Version 1 exportée en XML de projet \(2 tâches, 1 ressource, fichier existant remplacé\)/)).toBeVisible();
  expect(readFileSync(target, 'utf8')).toContain('<Name>Étude préalable</Name>');

  await rubrique(nav, 'Types de fichiers lus');
  await expect(page.locator('.documents-formats-tech tr[data-format="mpp"][data-module="documents"] td[data-operation="export"]')).toHaveText('partiel F2 — MPX et XML de projet seulement ; MPP binaire non pris en charge');
  await app.close();
});

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
