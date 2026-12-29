/**
 * FMT-PPTX (UC-28) — écarts d'une présentation `.pptx` générée, dans l'application assemblée : génération par l'écran,
 * modification du fichier hors de l'application, écart affiché avec sa provenance, report confirmé dans la fiche du projet,
 * relance conservée ; puis repère coupé dans l'éditeur : l'écran dit que la relecture est refusée, sans écart inventé.
 *
 * Le modèle est le corpus des formats (`tests/fixtures/formats/presentation/note.pptx`), importé et relié par l'API (le
 * parcours d'import par l'écran est prouvé par `fin-d-divergence-formats.spec.ts`). La modification « dans l'éditeur du
 * poste » est une réécriture de la copie de travail (même geste que `documents.spec.ts`) ; l'enregistrement réel par
 * LibreOffice Impress est éprouvé par `tests/integration/fmt-pptx-libreoffice.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip } from '../fixtures/formats/odf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { ajouterDocument } from './helpers/documents';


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

test('UC-28 .pptx : écart relu avec provenance, report confirmé, relance ; repère coupé : relecture refusée et dite', async () => {
  const s = sandbox();
  const template = join(s.root, 'Note pptx.pptx');
  copyFileSync(join(CORPUS_DIR, 'presentation', 'note.pptx'), template);

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace pptx');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace pptx'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace pptx');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const project = (await api<{ id: string; rev: number }[]>(page, 'projects.list', undefined))[0]!;
  await api(page, 'projects.update', { id: project.id, rev: project.rev, fields: { objectif: 'Moderniser l’intranet' } });
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await dialog.getByLabel('Échéance').fill(isoToday());
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: template, name: 'Note pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });

  // Génération par l'écran.
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await expect(doc.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toBeVisible();
  await expect(doc.getByRole('status').filter({ hasText: 'n’est pas prise en charge' })).toHaveCount(0);
  const list = await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project.id });
  const { workingPath } = await api<{ workingPath: string }>(page, 'documents.get', { documentId: list[0]!.item.id });

  // Modification hors application (enregistrement par l'éditeur), retour dans l'application.
  editZip(workingPath, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Moderniser et simplifier l’intranet') : x));
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await expect(doc.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');
  const row = doc.locator('tr[data-divergence="objectif"]');
  await expect(row).toContainText('Modifiée dans le document');
  await expect(row).toContainText('Moderniser et simplifier l’intranet');
  await expect(row).toContainText(/Champ «\sObjectif\s» du projet .*Refonte intranet/);
  await expect(doc.locator('tr[data-divergence]')).toHaveCount(1);
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeVisible();
  await shot(page, 'fmt-pptx-ecart', { hideNotifications: true });

  // Aucune correction silencieuse ; report confirmé seulement.
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Objectif')).toHaveValue('Moderniser l’intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  await row.getByRole('button', { name: 'Reporter dans la donnée : Projet — Objectif' }).click();
  await expect(dialog).toContainText('Nouvelle valeur (lue dans le document) : Moderniser et simplifier l’intranet');
  await dialog.getByRole('button', { name: 'Confirmer le report' }).click();
  await expect(dialog).toBeHidden();
  await expect(doc.locator('tr[data-divergence="objectif"]')).toHaveCount(0);
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Objectif')).toHaveValue('Moderniser et simplifier l’intranet');

  // Relance : version 2 et report conservés.
  await app.close();
  const second = await launch(s);
  const p2 = second.page;
  await p2.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(p2, 'Documents', { exact: true });
  await p2.locator('.documents-row[data-item-ref="N-1"]').click();
  const again = p2.locator('.documents-document[data-document-ref="N-1"]');
  await expect(again.locator('.documents-header')).toContainText('Version 2');
  await expect(again.locator('tr[data-divergence="objectif"]')).toHaveCount(0);
  await expect(again.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toBeVisible();

  // Repère coupé dans l'éditeur (fin de la valeur « objectif » effacée) : relecture refusée et dite, aucun écart, aucun report.
  editZip(workingPath, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace(/(simplifier l’intranet<\/a:t><\/a:r><a:r>(?:(?!<a:t>).)*<a:t>)[\u{E0000}-\u{E007F}]+/u, '$1') : x));
  await p2.evaluate('window.dispatchEvent(new Event("focus"))');
  await expect(again.locator('.documents-header')).toContainText('Version 3');
  const note = again.getByRole('status').filter({ hasText: 'n’a pas pu être relu' });
  await expect(note).toContainText('les repères de la valeur « objectif » ont été coupés');
  await expect(note).toContainText('Régénérez le document depuis le modèle');
  await expect(again.locator('tr[data-divergence]')).toHaveCount(0);
  await expect(again.getByRole('button', { name: /Reporter dans la donnée/ })).toHaveCount(0);
  await note.scrollIntoViewIfNeeded();
  await expect(note).toBeVisible();
  await shot(p2, 'fmt-pptx-repere-coupe', { hideNotifications: true });
  await second.app.close();
});
