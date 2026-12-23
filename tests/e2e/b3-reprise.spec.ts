/**
 * B3-REPRISE-DONNEES — parcours réels dans l'application assemblée (UC-25, UC-27, UC-28) : reprendre les valeurs d'un
 * document existant dans la fenêtre de génération, voir avant de valider, rien de repris en silence.
 * 4a : version précédente du même document (valeurs saisies dans le fichier). 4b : autre document du même projet (champs).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { editDocx, readPart, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { repriseMethod } from '../fixtures/reprise/method';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';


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

async function setup(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace reprise');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace reprise'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace reprise');
  await api(page, 'methods.importDefinition', { definition: repriseMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet', responsable: 'Camille' } });
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  return { app, page, projectId: project.id, templateId: tpl.id };
}

/** Écrit une valeur dans la copie de travail (comme un éditeur), puis revient dans l'application : version enregistrée. */
async function typeInFile(page: Page, documentId: string, objectif: string, save = true) {
  const d = await api<{ workingPath: string }>(page, 'documents.get', { documentId });
  editDocx(d.workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', objectif) : x));
  if (save) await page.evaluate('window.dispatchEvent(new Event("focus"))');
}

async function openDocuments(page: Page) {
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
}

test('cas 1 — régénérer en gardant les valeurs saisies dans le fichier : panneau, cases, clavier, copie non enregistrée', async () => {
  const s = sandbox();
  const { app, page, projectId, templateId } = await setup(s);
  const doc = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId, templateId, title: 'Note 1', fields: { auteur: 'Alice' } });
  const id = doc.document.item.id;
  await openDocuments(page);
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const view = page.locator('.documents-document[data-document-ref="N-1"]');

  // Saisie dans le fichier, retour dans l'application : version 2 enregistrée.
  await typeInFile(page, id, 'Objectif saisi dans Word');
  await expect(view.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');

  // La fenêtre de régénération n'a aucun formulaire de champs : le panneau ne propose que les valeurs du fichier.
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Reprendre les valeurs d’un autre document (facultatif)' })).toBeVisible();
  await expect(dialog.locator('[data-generation-field]')).toHaveCount(0);
  // Par défaut rien n'est repris, rien n'est affiché comme repris.
  await expect(dialog.getByLabel('Reprendre depuis')).toHaveValue('none');
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  const panel = dialog.locator('[data-reuse-panel]');
  const objectif = panel.locator('[data-reuse-line="objectif"]');
  await expect(objectif).toContainText('Objectif saisi dans Word');
  await expect(objectif).toContainText('Sera repris');
  await expect(objectif.getByRole('checkbox')).toBeChecked();
  await expect(panel.locator('[data-reuse-line="responsable"]')).toContainText('Déjà identique');
  await expect(panel.locator('[data-reuse-summary]')).toContainText('1 valeur sera reprise');
  await shot(page, 'b3-reprise-panneau-cas1');

  // Annuler laisse tout intact : rien n'a été généré, la fiche du projet n'a pas bougé.
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();
  expect((await api<{ versions: unknown[] }>(page, 'documents.get', { documentId: id })).versions).toHaveLength(2);

  // Clavier : tab jusqu'à la case, espace pour la décocher ; noms accessibles.
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  const box = dialog.locator('[data-reuse-line="objectif"]').getByRole('checkbox', { name: 'Projet — Objectif' });
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  // Décochée : la valeur reste aux données (version 3 sans la valeur saisie).
  const v3 = (await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: id })).versions[2]!;
  expect(readPart(await versionLue(page, v3))).toContain('Moderniser l’intranet');
  expect(readPart(await versionLue(page, v3))).not.toContain('Objectif saisi dans Word');

  // Cochée : la version 4 contient la valeur saisie ; la fiche du projet est inchangée ; l'écart apparaît.
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  // La version précédente est maintenant la version 3 (générée) : pas de valeur saisie, rien à reprendre.
  await expect(dialog.locator('[data-reuse-line="objectif"]')).toContainText('Déjà identique');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await typeInFile(page, id, 'Deuxième saisie');
  await expect(view.locator('tr[data-version="4"]')).toContainText('Modifiée hors application');
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  await expect(dialog.locator('[data-reuse-line="objectif"]')).toContainText('Deuxième saisie');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const detail = await api<{ versions: { absolutePath: string; report: { carryOver?: { values: { key: string }[] }; notices?: string[] } | null }[] }>(page, 'documents.get', { documentId: id });
  const v5 = detail.versions[4]!;
  expect(readPart(await versionLue(page, v5))).toContain('Deuxième saisie');
  expect(v5.report!.carryOver!.values.map((v) => v.key)).toEqual(['objectif']);
  expect((await api<{ project: { fields: Record<string, string> } }>(page, 'projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
  await expect(view.locator('[data-generation-notice]')).toContainText('1 valeur reprise du document N-1 (version 4)');
  const row = view.locator('tr[data-divergence="objectif"]');
  await expect(row).toContainText('Modifiée dans le document');
  await view.locator('[data-generation-notice]').scrollIntoViewIfNeeded();
  await shot(page, 'b3-reprise-compte-rendu-cas1');
  await row.scrollIntoViewIfNeeded();
  await shot(page, 'b3-reprise-ecart-cas1');

  // Un emplacement lié à un champ du document, modifié dans Word : sa ligne « ne peut pas être repris » est visible.
  await typeInFile(page, id, 'Troisième', false);
  const d = await api<{ workingPath: string }>(page, 'documents.get', { documentId: id });
  editDocx(d.workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:redacteur', 'Saisi dans Word') : x));
  // Copie de travail modifiée et non enregistrée : le panneau le dit et ne propose aucune reprise.
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  await expect(dialog.getByRole('alert')).toContainText('Enregistrer comme version 6');
  await expect(dialog.locator('[data-reuse-line]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await expect(view.locator('tr[data-version="6"]')).toBeVisible();
  await view.getByRole('button', { name: 'Régénérer depuis le modèle' }).click();
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'La version précédente de ce document' });
  const cannot = dialog.locator('[data-reuse-state="cannot"]', { hasText: 'champ de ce document' });
  await expect(cannot.first()).toBeVisible();
  await expect(cannot.first().getByRole('checkbox')).toHaveCount(0);
  await shot(page, 'b3-reprise-champ-du-document');
  await app.close();
});

test('cas 2 — nouveau document à partir d’un autre : champs préremplis visibles, section repliée ouverte, obligatoire refusé', async () => {
  const s = sandbox();
  const { app, page, projectId, templateId } = await setup(s);
  const src = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', {
    projectId,
    templateId,
    title: 'Source',
    fields: { auteur: 'Alice', resume: 'Résumé source', niveau: 'haut', taille: 4 },
  });
  await typeInFile(page, src.document.item.id, 'But saisi dans la source');
  await openDocuments(page);
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Auteur').first()).toHaveValue('');
  await dialog.getByLabel('Reprendre depuis').selectOption({ label: 'Un autre document de ce projet' });
  await dialog.getByLabel('Document d’origine').selectOption({ label: 'N-1 — Source' });
  const panel = dialog.locator('[data-reuse-panel]');
  await expect(panel.locator('[data-reuse-line="auteur"]')).toContainText('Sera repris');
  await expect(panel.locator('[data-reuse-line="niveau"]')).toContainText('Diffère');
  await expect(panel.locator('[data-reuse-line="niveau"]').getByRole('checkbox')).not.toBeChecked();
  await expect(panel.locator('[data-reuse-line="double"]')).toContainText('Ne peut pas être repris');
  await expect(panel.locator('[data-reuse-line="lie"]')).toContainText('Manque dans le document d’origine');
  // Préremplissage visible, modifiable, étiqueté comme repris.
  const auteur = dialog.locator('[data-generation-field="auteur"]');
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('Alice');
  await expect(auteur).toContainText('Repris du document N-1');
  // Le résumé est dans la section repliée : elle s'ouvre, et le panneau compte la valeur.
  const others = dialog.locator('details[data-section="others"]');
  await expect(others).toHaveAttribute('open', '');
  await expect(dialog.locator('[data-generation-field="resume"]').locator('input')).toHaveValue('Résumé source');
  await expect(panel.locator('[data-reuse-hidden]')).toContainText('dans « Autres informations (facultatif) »');
  await panel.locator('[data-reuse-line="double"]').scrollIntoViewIfNeeded();
  await shot(page, 'b3-reprise-etats-cas2');
  await auteur.scrollIntoViewIfNeeded();
  await shot(page, 'b3-reprise-prerempli-cas2');

  // Obligatoire manquant refusé en français : décocher « Auteur » le laisse vide.
  await panel.locator('[data-reuse-line="auteur"]').getByRole('checkbox').uncheck();
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Ce champ est obligatoire.')).toBeVisible();
  await shot(page, 'b3-reprise-obligatoire-refuse');

  // On recoche, puis on génère : valeurs du fichier et champs repris, trace dans le compte rendu.
  await panel.locator('[data-reuse-line="auteur"]').getByRole('checkbox').check();
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('Alice');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const list = await api<{ item: { id: string; ref: string } }[]>(page, 'documents.list', { projectId });
  const created = list.find((d) => d.item.ref === 'N-2')!;
  const detail = await api<{ item: { fields: Record<string, string> }; versions: { absolutePath: string; report: { carryOver?: { values: { key: string; kind: string }[] } } }[] }>(page, 'documents.get', { documentId: created.item.id });
  expect(detail.item.fields).toMatchObject({ auteur: 'Alice', resume: 'Résumé source' });
  expect(readPart(await versionLue(page, detail.versions[0]!))).toContain('But saisi dans la source');
  expect(detail.versions[0]!.report.carryOver!.values.map((v) => v.key).sort()).toEqual(['auteur', 'objectif', 'resume', 'taille']);
  await shot(page, 'b3-reprise-compte-rendu-cas2');
  await app.close();
});
