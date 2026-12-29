/**
 * D-288, tranche Doc-G — parcours d'écran du chef de projet sur l'application construite (fichiers fabriqués, données fictives) :
 * Claire reçoit un PPTX et un XLSX d'un partenaire et les corrige sans quitter Project OS.
 * 1. « Ajouter un document… » : la présentation reçue ; « Modifier dans Project OS ».
 * 2. Le bandeau des pertes est en tête, avant toute saisie (aucun champ avant « Modifier dans Project OS »).
 * 3. Titre d'une diapositive, cellule du tableau et notes modifiés ; un paragraphe verrouillé montre son motif.
 * 4. « Enregistrer comme version 2 » : V1 et V2 listées ; le fichier de V2 porte le nouveau texte, V1 intacte.
 * 5. Classeur : la cellule à formule reste verrouillée avec son motif ; une valeur modifiée. Panne : une version concurrente
 *    arrive pendant la saisie → refus, brouillon gardé, « Comparer et fusionner » absent (réservé au DOCX) ; reprise en V3.
 * 6. « Types de fichiers lus » : XLSX et PPTX « partiellement pris en charge », « Aucun écart bloquant ».
 * 7. Fermer puis rouvrir l'application : la V2 de la présentation est retrouvée et relue.
 */
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { writeRecuPptx, writeRecuXlsx } from '../fixtures/formats/recus-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { motsInterdits } from './helpers/w4-3-mots';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { fermerMenu, gesteVersion, menuVersion } from './helpers/documents';
import { ajouterDocument } from './helpers/documents';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string; sha256: string }[] };

async function addDocument(page: Page, projectId: string, path: string, title: string): Promise<Detail> {
  await ajouterDocument(page, 'Ajouter un document…');
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await dialog.getByLabel('Fichier').fill(path);
  await dialog.getByLabel('Titre du document').fill(title);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const list = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId });
  const found = list.find((d) => d.item.title === title)!;
  return api<Detail>(page, 'documents.get', { documentId: found.item.id });
}

test('fichiers reçus : présentation et classeur corrigés dans Project OS, pertes dites, versions, panne, formats, relance', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const dir = join(s.root, 'recus');
  mkdirSync(dir, { recursive: true });
  const pptx = writeRecuPptx(join(dir, 'support-partenaire.pptx'));
  const xlsx = writeRecuXlsx(join(dir, 'suivi-partenaire.xlsx'));
  let { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Portail');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portail'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Portail');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail agents', code: 'POR', methodKey: 'test.documents' })).id;
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Portail agents');
  await ongletProjet(page, 'Documents', { exact: true });

  // 1. La présentation reçue est ajoutée, puis « Modifier dans Project OS ».
  const support = await addDocument(page, projectId, pptx, 'Support du partenaire');
  const v1Sha = sha(await versionLue(page, support.versions[0]!));
  await page.locator(`.documents-row[data-item-ref="${support.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${support.item.ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');

  // 2. Pertes dites en tête, avant toute saisie : aucun champ de diapositive tant que la modification n'a pas commencé.
  const losses = editor.locator('[data-native-losses]');
  await expect(losses).toBeVisible();
  await expect(losses).toContainText('La disposition n’est pas recalculée : un texte plus long peut déborder de sa zone.');
  await expect(losses).toContainText('Les marques de vérification orthographique sont retirées des paragraphes réécrits.');
  await expect(losses).toContainText('masque');
  await expect(losses).toContainText('1 diapositive masquée');
  await expect(editor.getByLabel('Titre de la diapositive 1')).toHaveCount(0);
  await expect(editor.getByTestId('native-slides')).toContainText('Lancement du portail');
  await expect(editor.locator('[data-native-slide="3"]')).toContainText('masquée');
  // Gestes du DOCX absents : comparer, exports DOCX et PDF sans convertisseur.
  await expect(editor.getByTestId('native-export')).toHaveCount(0);
  await expect(editor.getByTestId('native-menu')).toHaveCount(0);
  await shot(page, 'doc-g-01-pertes');
  await editor.getByTestId('native-start').click();
  const lossesBox = (await losses.boundingBox())!;
  const slidesBox = (await editor.getByTestId('native-slides').boundingBox())!;
  expect(lossesBox.y).toBeLessThan(slidesBox.y);

  // 3. Titre, cellule du tableau, notes ; le paragraphe à mise en forme mixte reste verrouillé avec son motif.
  await editor.getByLabel('Titre de la diapositive 1').fill('Ouverture du portail des agents');
  await editor.getByLabel('Tableau 1 de la diapositive 2, ligne 2, colonne 2').fill('75 %');
  await editor.getByLabel('Notes de la diapositive 1, paragraphe 2').fill('Remercier Claire et Marie Martin');
  await expect(editor.getByText('verrouillé : mise en forme différente selon les passages')).toBeVisible();
  await shot(page, 'doc-g-02-saisie-presentation');

  // 4. « Enregistrer comme version 2 » : V1 et V2 listées ; V2 porte les corrections ; V1 à l'octet.
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor.getByTestId('native-slides')).toContainText('Ouverture du portail des agents');
  for (const v of [1, 2]) {
    await expect((await menuVersion(docView, v)).getByRole('menuitem', { name: `Lire la version ${v} dans Project OS` })).toBeVisible();
    await fermerMenu(page);
  }
  const afterPptx = await api<Detail>(page, 'documents.get', { documentId: support.item.id });
  expect(afterPptx.versions.map((v) => v.version)).toEqual([1, 2]);
  expect(readZipPart(await versionLue(page, afterPptx.versions[1]!), 'ppt/slides/slide1.xml')).toContain('Ouverture du portail des agents');
  expect(readZipPart(await versionLue(page, afterPptx.versions[1]!), 'ppt/notesSlides/notesSlide2.xml')).toContain('Remercier Claire et Marie Martin');
  expect(sha(await versionLue(page, support.versions[0]!))).toBe(v1Sha);
  const lossTexts = await losses.innerText();
  await editor.getByRole('button', { name: 'Fermer', exact: true }).click();

  // 5. Classeur : cellule à formule verrouillée avec son motif ; valeur modifiée ; version concurrente pendant la saisie.
  const suivi = await addDocument(page, projectId, xlsx, 'Suivi du partenaire');
  await page.locator(`.documents-row[data-item-ref="${suivi.item.ref}"]`).click();
  const sheetView = page.locator(`.documents-document[data-document-ref="${suivi.item.ref}"]`);
  await sheetView.getByTestId('document-native').click();
  const sheetEditor = page.getByTestId('native-editor');
  await expect(sheetEditor.locator('[data-native-losses]')).toContainText('Les résultats des formules ne sont recalculés qu’à l’ouverture dans un tableur');
  await expect(sheetEditor.locator('[data-native-losses]')).toContainText('Les listes de validation ne sont pas contrôlées');
  await sheetEditor.getByTestId('native-start').click();
  const suiviSheet = sheetEditor.locator('[data-native-sheet="Suivi"]');
  await expect(suiviSheet.locator('td[data-native-cell="D2"]')).toHaveAttribute('title', 'Cellule D2 verrouillée : cellule calculée (formule) : son résultat est recalculé par le tableur');
  await expect(sheetEditor.getByLabel('Feuille « Suivi », cellule D2')).toHaveCount(0);
  await suiviSheet.locator('[data-native-locked-list] summary').click();
  await expect(suiviSheet.locator('[data-native-locked-cell="D2"]')).toHaveText('D2 : cellule calculée (formule) : son résultat est recalculé par le tableur');
  await expect(sheetEditor.locator('[data-native-sheet="Protégée"]')).toContainText('Non modifiable ici : feuille protégée.');
  await sheetEditor.getByLabel('Feuille « Suivi », cellule B2').fill('14,25');
  await shot(page, 'doc-g-03-saisie-classeur');
  // Panne : Marie enregistre une version 2 (autre poste, simulé par l'API) pendant la saisie de Claire.
  await api(page, 'documents.saveNativeVersion', { documentId: suivi.item.id, baseVersion: 1, blocks: [], cells: [{ sheet: 'Budget', ref: 'B1', value: '1 500' }] });
  await sheetEditor.getByTestId('native-save').click();
  const conflict = sheetEditor.locator('[data-native-conflict="2"]');
  await expect(conflict).toContainText('La version 2 (ajoutée par Claire) est plus récente que la version 1 que vous modifiez : rien n’a été enregistré.');
  await expect(sheetEditor.getByLabel('Feuille « Suivi », cellule B2')).toHaveValue('14,25');
  await expect(conflict.getByTestId('native-merge-open')).toHaveCount(0);
  expect((await api<Detail>(page, 'documents.get', { documentId: suivi.item.id })).versions.map((v) => v.version)).toEqual([1, 2]);
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 3' }).click();
  await expect(sheetEditor).toHaveAttribute('data-native-version', '3');
  const afterXlsx = await api<Detail>(page, 'documents.get', { documentId: suivi.item.id });
  expect(afterXlsx.versions.map((v) => v.version)).toEqual([1, 2, 3]);
  expect(readZipPart(await versionLue(page, afterXlsx.versions[2]!), 'xl/worksheets/sheet1.xml')).toContain('<c r="B2" s="2"><v>14.25</v></c>');
  expect(readZipPart(await versionLue(page, afterXlsx.versions[2]!), 'xl/workbook.xml')).toContain('fullCalcOnLoad="1"');
  expect(readZipPart(await versionLue(page, afterXlsx.versions[1]!), 'xl/worksheets/sheet2.xml')).toContain('<v>1500</v>');
  await sheetEditor.getByRole('button', { name: 'Fermer', exact: true }).click();

  // 6. « Types de fichiers lus » : XLSX et PPTX partiellement pris en charge ; aucun écart bloquant.
  await rubrique(nav, 'Types de fichiers lus');
  for (const format of ['xlsx', 'pptx']) {
    const edit = page.locator(`.documents-formats-table tr[data-format="${format}"][data-module="documents"] td[data-operation="edit"]`);
    await expect(edit.locator('.badge')).toHaveText('partiellement pris en charge');
  }
  await expect(page.locator('.documents-formats-table .badge-danger')).toHaveCount(0);
  await expect(page.locator('[data-formats-blocking]')).toHaveText('Aucun écart bloquant parmi les opérations indispensables.');
  const formatTexts = await page.locator('.documents-formats-table td[data-operation="edit"]').allInnerTexts();
  expect(motsInterdits([lossTexts, ...formatTexts].join('\n'))).toEqual([]);
  expect([lossTexts, ...formatTexts].join('\n')).not.toMatch(/\(s\)|ProjectOS/);
  await shot(page, 'doc-g-04-formats');
  expect(problems).toEqual([]);
  await app.close();

  // 7. Fermer puis rouvrir : la V2 de la présentation est retrouvée et relue dans Project OS.
  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Portail agents');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator(`.documents-row[data-item-ref="${support.item.ref}"]`).click();
  const again = page.locator(`.documents-document[data-document-ref="${support.item.ref}"]`);
  await gesteVersion(again, 2, 'Lire la version 2 dans Project OS');
  const reread = page.getByTestId('native-editor');
  await expect(reread).toHaveAttribute('data-native-version', '2');
  await expect(reread.getByTestId('native-slides')).toContainText('Ouverture du portail des agents');
  await expect(reread.getByTestId('native-slides')).toContainText('75 %');
  await expect(reread.getByTestId('native-slides')).toContainText('Remercier Claire et Marie Martin');
  await app.close();
});
