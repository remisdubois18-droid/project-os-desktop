/**
 * FIN-D (UC-28) — divergence documentaire par format, dans l'application assemblée (parcours réel de `documents.spec.ts`,
 * rejoué pour les formats qui relisent les valeurs : `.odt`, `.xlsx`, `.ods`, `.pptx` depuis FMT-PPTX) et, pour `.odp`,
 * le message de limite montré à l'écran (aucune relecture, donc aucun écart inventé).
 *
 * Modèles : le corpus des formats (`tests/fixtures/formats/**`, mêmes emplacements pour tous les formats). La modification
 * « dans l'éditeur du poste » est une réécriture du fichier de la copie de travail (même geste que `documents.spec.ts`).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip } from '../fixtures/formats/odf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';


async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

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

interface Case {
  ext: string;
  /** Fichier du corpus, relatif à `tests/fixtures/formats/`. */
  file: string;
}

/**
 * Parcours commun : modèle importé par l'écran, correspondances, publication, génération pour un projet, puis modification
 * du fichier hors de l'application et retour dans l'application. Rend l'application, la page, le document et la copie de travail.
 */
async function generated(c: Case) {
  const s = sandbox();
  const today = isoToday();
  const template = join(s.root, `Note ${c.ext}.${c.ext}`);
  copyFileSync(join(CORPUS_DIR, c.file), template);

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill(`Espace ${c.ext}`);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, `Espace ${c.ext}`));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(`Espace ${c.ext}`);
  await api(page, 'methods.importDefinition', { definition: noteMethod() });

  await page.getByRole('button', { name: 'Nouveau projet' }).click();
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
  await dialog.getByLabel('Échéance').fill(today);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Import du modèle, correspondances et publication par l'écran.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel(/^Fichier modèle/)).toHaveValue(template);
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode de test documentaire (1.0.0)' });
  await expect(dialog.getByLabel('Type de document')).toHaveValue('note');
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator(`.documents-template[data-template="Note ${c.ext}"]`);
  await expect(tpl.locator('.documents-slot')).toHaveCount(8);
  const bind = async (slot: string, label: string) => tpl.getByLabel(`Donnée pour « ${slot} »`).selectOption({ label });
  await bind('projet', 'Projet — Nom');
  await bind('objectif', 'Projet — Objectif');
  await bind('responsable', 'Projet — Responsable du projet');
  await bind('redacteur', 'Note — Rédacteur');
  await bind('statut', 'Note — Statut');
  await bind('reference', 'Note — Référence');
  await bind('date', 'Date de génération');
  await tpl.getByLabel('Éléments listés pour « actions »').selectOption({ label: 'Actions' });
  await tpl.getByLabel('Filtre').selectOption('open');
  await tpl.getByLabel('{{actions.ref}}').selectOption({ label: 'Référence' });
  await tpl.getByLabel('{{actions.titre}}').selectOption({ label: 'Titre' });
  await tpl.getByLabel('{{actions.echeance}}').selectOption({ label: 'Échéance' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // Génération pour le projet.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Générer un document' }).click();
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await expect(doc.locator('tr[data-version="1"]')).toContainText('Générée depuis le modèle');
  const list = await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project.id });
  const detail = await api<{ workingPath: string }>(page, 'documents.get', { documentId: list[0]!.item.id });
  return { s, app, page, doc, dialog, workingPath: detail.workingPath };
}

/** Simule l'enregistrement du fichier par l'éditeur du poste puis le retour dans l'application (focus de la fenêtre). */
async function editedOutside(page: Page, workingPath: string, doc: ReturnType<Page['locator']>) {
  editZip(workingPath, (x) => x.replaceAll('Moderniser l’intranet', 'Moderniser et simplifier l’intranet'));
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await expect(doc.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');
  await expect(doc.locator('.documents-header')).toContainText('Version 2');
}

const READING: Case[] = [
  { ext: 'odt', file: 'texte/note.odt' },
  { ext: 'xlsx', file: 'tableur/note.xlsx' },
  { ext: 'ods', file: 'tableur/note.ods' },
  { ext: 'pptx', file: 'presentation/note.pptx' },
];

for (const c of READING) {
  test(`UC-28 .${c.ext} : écart relu après modification hors application, provenance, report tracé, relance`, async () => {
    const g = await generated(c);
    const { page, doc, dialog } = g;
    let { app } = g;
    await expect(doc.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toBeVisible();

    await editedOutside(page, g.workingPath, doc);
    const row = doc.locator('tr[data-divergence="objectif"]');
    await expect(row).toContainText('Modifiée dans le document');
    await expect(row).toContainText('Moderniser et simplifier l’intranet');
    await expect(row).toContainText('Champ « Objectif » du projet « Refonte intranet »');
    await shot(page, `fin-d-divergence-${c.ext}`);

    // Aucune correction silencieuse : la donnée n'a pas changé tant que le report n'est pas confirmé.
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

    // Fermer, relancer : version 2 et report conservés, plus d'écart sur l'objectif.
    await app.close();
    const second = await launch(g.s);
    app = second.app;
    await second.page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(second.page, 'Documents', { exact: true });
    await second.page.locator('.documents-row[data-item-ref="N-1"]').click();
    const again = second.page.locator('.documents-document[data-document-ref="N-1"]');
    await expect(again.locator('.documents-header')).toContainText('Version 2');
    await expect(again.locator('tr[data-divergence="objectif"]')).toHaveCount(0);
    await app.close();
  });
}

const SLIDES: Case[] = [{ ext: 'odp', file: 'presentation/note.odp' }];

for (const c of SLIDES) {
  test(`UC-28 .${c.ext} : limite dite à l'écran (valeurs non relues), aucun écart inventé, report impossible`, async () => {
    const g = await generated(c);
    const { page, doc } = g;
    const note = doc.getByRole('status').filter({ hasText: 'n’est pas prise en charge' });
    // Avant comme après une modification hors application : la limite est écrite, avec sa raison et la conduite à tenir.
    await expect(note).toContainText(`La relecture des valeurs d’un document .${c.ext === 'odp' ? 'odp' : 'pptx'} n’est pas prise en charge`);
    await expect(note).toContainText('aucun repère');
    await expect(note).toContainText('régénérez-le depuis le modèle');
    await expect(doc.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toHaveCount(0);

    await editedOutside(page, g.workingPath, doc);
    await expect(note).toContainText('régénérez-le depuis le modèle');
    await expect(doc.locator('tr[data-divergence]')).toHaveCount(0);
    await expect(doc.getByRole('button', { name: /Reporter dans la donnée/ })).toHaveCount(0);
    await expect(doc.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toHaveCount(0);
    await shot(page, `fin-d-divergence-${c.ext}-limite`);
    await g.app.close();
  });
}
