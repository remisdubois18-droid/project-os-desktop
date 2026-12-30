/**
 * Chantier L, lots FMT-0 et FMT-1 (écran des formats mis à jour par la mission 2 : classeurs et présentations) — parcours réel dans l'application assemblée : importer un modèle ODF texte
 * (`.odt`) par la boîte de dialogue, relier ses emplacements, prévisualiser, publier, générer un document `.odt` pour
 * un projet ; puis l'écran « Types de fichiers lus » (lecture seule), fidèle à la matrice.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart, writeOdt } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { versionLue } from './helpers/magasin';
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

test('modèle ODT : import, correspondances, aperçu, génération d’un .odt ; écran des formats', async () => {
  const s = sandbox();
  const template = join(s.root, 'Note ODF.odt');
  copyFileSync(join(CORPUS_DIR, 'texte', 'note.odt'), template);
  const unreadable = writeOdt(join(s.root, 'Meta illisible.odt'), { meta: '<?xml version="1.0"?>\n<!DOCTYPE x [<!ENTITY e "x">]><x/>' });

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace formats');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace formats'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace formats');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents', fields: { objectif: 'Moderniser l’intranet' } });

  // 1. Import d'un modèle .odt (chemin saisi) : inspection préalable, association, import.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(/^Fichier modèle/)).toBeVisible();
  // STU-22 (audit du 21/12/2026) : le nom du champ dit la sorte de fichier, pas la liste des extensions.
  await expect(dialog.getByText('Fichier modèle (document Word, tableur ou présentation)')).toBeVisible();
  // Partie de métadonnées illisible : l'écran annonce que le retrait est impossible (relance 4, R3-L-5).
  await dialog.getByLabel(/^Fichier modèle/).fill(unreadable);
  await expect(dialog.locator('[data-import-inspection="true"]')).toContainText('Retrait des métadonnées impossible : une partie du fichier est illisible');
  await expect(dialog.locator('[data-import-inspection="true"]')).toContainText('Partie illisible (meta.xml');
  await dialog.getByLabel(/^Fichier modèle/).fill(template);
  await expect(dialog.locator('[data-import-inspection="true"]')).not.toContainText('Retrait des métadonnées impossible');
  await dialog.getByLabel('Nom du modèle').fill('Note ODF');
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode de test documentaire (1.0.0)' });
  await expect(dialog.getByLabel('Type de document')).toHaveValue('note');
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Note ODF"]');
  await expect(tpl.locator('.documents-slot')).toHaveCount(8);

  // 2. Correspondances, aperçu, publication.
  const bind = async (slot: string, label: string) => tpl.getByLabel(`Donnée pour « ${slot} »`).selectOption({ label });
  await bind('projet', 'Projet — Nom');
  await bind('objectif', 'Projet — Objectif');
  await bind('responsable', 'Projet — Responsable du projet');
  await bind('redacteur', 'Note — Rédacteur');
  await bind('statut', 'Note — Statut');
  await bind('reference', 'Note — Référence');
  await bind('date', 'Date de génération');
  await tpl.getByLabel('Éléments listés pour « actions »').selectOption({ label: 'Actions' });
  await tpl.getByLabel('{{actions.ref}}').selectOption({ label: 'Référence' });
  await tpl.getByLabel('{{actions.titre}}').selectOption({ label: 'Titre' });
  await tpl.getByLabel('{{actions.echeance}}').selectOption({ label: 'Échéance' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode');
  await expect(tpl.locator('.documents-preview')).toContainText('Objectif : ‹Projet — Objectif›');
  await tpl.getByLabel('Données de l’aperçu').selectOption({ label: 'Projet « Refonte intranet »' });
  await expect(tpl.locator('.documents-preview')).toContainText('Objectif : Moderniser l’intranet');
  await shot(page, 'l01-modele-odt');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // 3. Génération pour le projet : document .odt, version 1, valeur absente signalée.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await expect(doc.locator('.documents-missing')).toContainText('Projet — Responsable du projet');
  const listed = (await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project.id }))[0]!;
  const detail = await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: listed.item.id });
  const generated = await versionLue(page, detail.versions[0]!);
  expect(generated).toMatch(/\.odt$/);
  expect(readZipPart(generated, 'content.xml')).toContain('<text:bookmark-start text:name="pos:objectif"/>Moderniser l’intranet');
  expect(readZipPart(generated, 'mimetype')).toBe('application/vnd.oasis.opendocument.text');

  // 4. Écran « Types de fichiers lus » : lecture seule, fidèle à la matrice.
  await rubrique(nav, 'Types de fichiers lus');
  await autresGestes(page, 'Tous les formats et leur détail');
  await expect(page.getByRole('heading', { name: 'Types de fichiers lus', exact: true })).toBeVisible();
  // Demande U-4 (guide du ton) : tableau principal sans module, lot ni fidélité ; état court ; phrase sans « (s) ».
  // Formats distincts, pas les lignes format × module (MC73-L-1) : 32 formats couverts, bases LibreOffice comprises (D-751) ; MPP/MPX partiel reste visible dans le tableau complet.
  await expect(page.locator('[data-formats-summary]')).toHaveText('32 formats pris en charge.');
  const main = page.locator('.documents-formats-table').first();
  await expect(main.locator('thead')).not.toContainText('Module');
  await expect(main.locator('thead')).not.toContainText('Lot');
  const mainOdt = page.locator('.documents-formats-table tr[data-format="odt"][data-module="documents"]');
  await expect(mainOdt.locator('td[data-operation="generate"]')).toHaveText('pris en charge');
  await expect(page.locator('.documents-formats-table tr[data-format="doc"] td[data-operation="import"]')).toHaveText('pris en charge avec convertisseur');
  const oneLimit = 'Texte des sections .one, si le lecteur OneNote est disponible sur ce poste ; fichiers .onepkg non lus.';
  const oneImport = page.locator('.documents-formats-table tr[data-format="one"][data-module="documents"] td[data-operation="import"]');
  await expect(oneImport.locator('.badge')).toHaveText('partiellement pris en charge');
  await expect(oneImport.locator('.small')).toHaveText(oneLimit);
  const xlsbLimit = 'Petits XLSX/XLTX sans formules : 8 feuilles, 10 000 cellules/positions et 1 million de caractères au plus ; fonctions complexes et structures non conservées refusées, présentation approchée.';
  const xlsbExport = page.locator('.documents-formats-table tr[data-format="xlsb"][data-module="documents"] td[data-operation="export"]');
  await expect(xlsbExport.locator('.badge')).toHaveText('partiellement pris en charge');
  await expect(xlsbExport.locator('.small')).toHaveText(xlsbLimit);
  await expect(page.locator('.documents-formats-table').getByText(/couvert F\d/u)).toHaveCount(0);
  await expect(main).not.toContainText(/\bF[123]\b/u);
  // Détails techniques : repliés ; partie de l'application et fidélité, sans responsable, lot ni référence (G-documents-17).
  const details = page.locator('.documents-formats-details').first();
  await expect(details.locator('.documents-formats-tech')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('.documents-formats-tech thead')).toContainText('Partie de l’application');
  await expect(details.locator('.documents-formats-tech thead')).not.toContainText('Lot');
  await expect(page.locator('.documents-formats-table tr[data-format="docm"]')).not.toContainText('EC-31');
  await expect(page.locator('.documents-formats-tech tr[data-format="docm"]')).not.toContainText('EC-31');
  const odt = page.locator('.documents-formats-tech tr[data-format="odt"][data-module="documents"]');
  for (const op of ['import', 'generate', 'export']) await expect(odt.locator(`td[data-operation="${op}"]`)).toHaveText('pris en charge : fidèle');
  await expect(odt.locator('td[data-operation="preview"]')).toHaveText('pris en charge : texte seul');
  await expect(page.locator('.documents-formats-tech tr[data-format="one"][data-module="documents"] td[data-operation="import"]')).toHaveText(`partiellement pris en charge : texte seul — ${oneLimit}`);
  await expect(page.locator('.documents-formats-tech tr[data-format="xlsb"][data-module="documents"] td[data-operation="export"]')).toHaveText(`partiellement pris en charge : structure conservée — ${xlsbLimit}`);
  // Mission 4 (FMT-6) : formats importés comme pièce, texte lu.
  await expect(page.locator('.documents-formats-tech tr[data-format="wordxml"] td[data-operation="preview"]')).toHaveText('pris en charge : texte seul');
  // Mission 4 : texte enrichi natif ; binaires anciens par conversion (convertisseur facultatif).
  await expect(page.locator('.documents-formats-tech tr[data-format="rtf"] td[data-operation="generate"]')).toHaveText('pris en charge : fidèle');
  await expect(page.locator('.documents-formats-tech tr[data-format="doc"] td[data-operation="import"]')).toHaveText('pris en charge avec convertisseur : structure conservée');
  await expect(page.locator('.documents-formats-tech tr[data-format="xlsx"][data-module="imports"] td[data-operation="import"]')).toHaveText('pris en charge : structure conservée');
  await expect(page.locator('.documents-formats-tech tr[data-format="accdb"][data-module="imports"] td[data-operation="import"]')).toHaveText('pris en charge : structure conservée');
  await expect(page.locator('.documents-formats-tech tr[data-format="odb"][data-module="imports"] td[data-operation="import"]')).toHaveText('pris en charge : structure conservée');
  await expect(page.locator('.documents-formats-table tr[data-format="odb"][data-module="imports"] td[data-operation="import"]')).toContainText('pris en charge');
  await expect(page.locator('.documents-formats-tech tr[data-format="ics"][data-module="connectors"] td[data-operation="import"]')).toHaveText('pris en charge : structure conservée');
  await expect(page.locator('.documents-formats-tech tr[data-format="xlsx"][data-module="connectors"] td[data-operation="import"]')).toHaveText('pris en charge : structure conservée');
  // Lot R6 (chantier R), branché par L : planification importée (MPX, XML de projet).
  await expect(page.locator('.documents-formats-tech tr[data-format="mpp"][data-module="imports"] td[data-operation="import"]')).toHaveText('partiellement pris en charge : structure conservée — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21)'); // IMP-MPP (D-253)
  await expect(page.locator('.documents-formats-tech tr[data-format="mpp"][data-module="documents"] td[data-operation="export"]')).toHaveText('partiellement pris en charge : structure conservée — MPX et XML de projet seulement ; MPP binaire non pris en charge');
  // Ligne `.vsdx` : export du graphe des dépendances couvert, libellé et case cohérents (MC19-L-1, MC19-L-4).
  await expect(page.locator('.documents-formats-table tr[data-format="vsdx"][data-module="documents"]')).toContainText('export du graphe des dépendances');
  const vsdx = page.locator('.documents-formats-tech tr[data-format="vsdx"][data-module="documents"]');
  await expect(vsdx.locator('td[data-operation="export"]')).toHaveText('pris en charge : structure conservée');
  await expect(vsdx.locator('td[data-operation="import"]')).toHaveText('pris en charge : texte seul');
  await expect(page.locator('.documents-formats-tech tr[data-format="mpp"][data-module="documents"] td[data-operation="preview"]')).toHaveText('partiellement pris en charge : texte seul — MPX et XML de projet seulement ; MPP binaire non pris en charge');
  await page.getByLabel('État').selectOption('covered');
  // Mission 3 de L : variantes avec macros (.docm, .xlsm, .pptm), documents ODF à plat (.fodt, .fods, .fodp) et export
  // des vues de la méthode (.xlsx, .ods, .csv : module « Export des vues ») ; mission 4 : export PDF avec convertisseur,
  // texte enrichi (.rtf), binaires anciens par conversion (.doc, .xls, .xlsb, .ppt), formats importés comme pièce
  // (XML Word 2003, message, dessin, formule, diagramme), publication (aperçu et export PDF avec convertisseur).
  // Lot R6 : contacts (vCard) et planification (MPX, XML de projet) dans l'import ; aperçu d'un planning (Documents).
  await expect(page.locator('.documents-formats-table tbody tr')).toHaveCount(41);
  for (const format of ['xlsx', 'ods', 'csv']) await expect(page.locator(`.documents-formats-tech tr[data-format="${format}"][data-module="views"] td[data-operation="export"]`)).toHaveText('pris en charge : structure conservée');
  for (const format of ['docm', 'xlsm', 'pptm', 'fodt', 'fods', 'fodp']) await expect(page.locator(`.documents-formats-tech tr[data-format="${format}"][data-module="documents"] td[data-operation="generate"]`)).toHaveText('pris en charge : fidèle');
  await page.getByLabel('Famille').selectOption({ label: 'Tableur' });
  // Import CSV et XLSX, export CSV du journal (coordination, EC-45), classeur et tableur d'échange (connecteurs, M),
  // modèles de classeurs .xlsx, .xltx et .ods (documents, mission 2 du chantier L), .xlsm et .fods (mission 3), export
  // des vues en .xlsx, .ods et .csv ; .xls et .xlsb par conversion ; export .xlt ajouté après audit.
  await expect(page.locator('.documents-formats-table tbody tr')).toHaveCount(15);
  for (const format of ['xlsx', 'xltx', 'ods']) await expect(page.locator(`.documents-formats-tech tr[data-format="${format}"][data-module="documents"] td[data-operation="generate"]`)).toHaveText('pris en charge : fidèle');
  await page.getByLabel('Famille').selectOption({ label: 'Présentation' });
  // Modèles de présentations .pptx (et .potx, .ppsx) et .odp (et .otp) (documents, mission 2 du chantier L), .pptm et
  // .fodp (mission 3) ; .ppt par conversion (mission 4).
  await expect(page.locator('.documents-formats-table tbody tr')).toHaveCount(5);
  await expect(page.locator('.documents-formats-tech tr[data-format="pptx"][data-module="documents"] td[data-operation="preview"]')).toHaveText('pris en charge : texte seul');
  await page.getByLabel('État').selectOption('all');
  await page.getByLabel('Famille').selectOption('all');
  await expect(page.locator('.documents-formats-table tr[data-format="csv"]').first()).toBeVisible();
  await page.getByLabel('Famille').selectOption('text');
  await shot(page, 'l02-formats');
  await app.close();
});
