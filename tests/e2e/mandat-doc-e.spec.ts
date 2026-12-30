/**
 * D-288, tranche Doc-E (L2.3-o) — parcours d'écran du chef de projet sur l'application construite : menu « Formats pris en
 * charge » → colonnes « Modifier dans Project OS » et « Diffuser » ; document Word « partiellement pris en charge » ; classeur
 * Excel et présentation PowerPoint : « partiellement pris en charge » depuis Doc-G ; ligne « Aucun écart bloquant » ; « Détails techniques »
 * avec la fidélité ; introduction corrigée (plus de « la modification se fait dans l'éditeur du poste ») ; aucun mot interdit.
 * Recoupement avec le produit : sur la page d'un classeur importé, « Modifier dans Project OS » est offert depuis la tranche
 * Doc-G (D-288), comme pour un document Word, à côté d'« Ouvrir pour modifier » ; la case « Diffuser » nomme le geste « Exporter une copie… » de la
 * version, présent sur la ligne de la version du classeur (« Exporter une copie (.xlsx)… ») et du document Word (relecture,
 * réserve R2). Case « Modifier » du document Word : commentaires et révisions « montrés verrouillés », jamais « non listés »
 * (réserve R3). L'écran des formats ne lit aucune donnée de projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { motsInterdits } from './helpers/w4-3-mots';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';
import { fermerMenu, menuVersion } from './helpers/documents';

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

test('matrice des formats : « Modifier dans Project OS », « Diffuser », écarts bloquants ; recoupement sur la page d’un classeur', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Formats');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Formats'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Formats');

  // 1. Écran « Types de fichiers lus ».
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Types de fichiers lus');
  await expect(page.getByRole('heading', { name: 'Types de fichiers lus', exact: true })).toBeVisible();
  await autresGestes(page, 'Tous les formats et leur détail');
  const intro = page.locator('.documents-formats .documents-header');
  await expect(intro).toContainText('modifier dans Project OS, diffuser');
  await expect(intro).toContainText('« écart bloquant »');
  await expect(intro).not.toContainText('La modification d’un fichier se fait dans l’éditeur de votre poste');

  const main = page.locator('.documents-formats-table').first();
  await expect(main.locator('thead th')).toHaveText(['Format', 'Extensions', 'Importer', 'Prévisualiser', 'Générer', 'Exporter', 'Modifier dans Project OS', 'Diffuser']);
  const word = page.locator('.documents-formats-table tr[data-format="docx"][data-module="documents"]');
  await expect(word.locator('td[data-operation="edit"] .badge')).toHaveText('partiellement pris en charge');
  await expect(word.locator('td[data-operation="edit"] .small')).toContainText('tout autre contenu reste verrouillé');
  await expect(word.locator('td[data-operation="edit"] .small')).toContainText('commentaires et révisions : montrés verrouillés avec leur motif, ni acceptés ni refusés dans Project OS');
  await expect(word.locator('td[data-operation="edit"]')).not.toContainText('non listés');
  await expect(word.locator('td[data-operation="distribute"] .badge')).toHaveText('partiellement pris en charge');
  await expect(word.locator('td[data-operation="distribute"] .small')).toContainText('Geste « Exporter une copie… » du menu de la version');
  // D-288, tranche Doc-G : modifier un classeur Excel et une présentation PowerPoint ne sont plus des écarts bloquants.
  for (const format of ['xlsx', 'pptx']) {
    const edit = page.locator(`.documents-formats-table tr[data-format="${format}"][data-module="documents"] td[data-operation="edit"]`);
    await expect(edit.locator('.badge')).toHaveText('partiellement pris en charge');
  }
  await expect(page.locator('.documents-formats-table .badge-danger')).toHaveCount(0);
  for (const format of ['xlsx', 'pptx', 'pdf', 'odt']) {
    await expect(page.locator(`.documents-formats-table tr[data-format="${format}"][data-module="documents"] td[data-operation="distribute"] .badge`)).toHaveText('partiellement pris en charge');
  }
  await expect(page.locator('.documents-formats-table tr[data-format="odt"][data-module="documents"] td[data-operation="edit"]')).toHaveText('à faire');
  await expect(page.locator('.documents-formats-table tr[data-format="rtf"] td[data-operation="edit"]')).toHaveText('sans objet');
  const blocking = page.locator('[data-formats-blocking]');
  await expect(blocking).toHaveAttribute('data-formats-blocking', '0');
  await expect(blocking).toHaveText('Aucun écart bloquant parmi les opérations indispensables.');
  // Résumé inchangé : formats distincts dont au moins une opération est couverte.
  await expect(page.locator('[data-formats-summary]')).toHaveText('32 formats pris en charge.');
  // Aucune fidélité dans le tableau principal ; libellé complet dans « Détails techniques ».
  await expect(main).not.toContainText(/\bF[123]\b/u);
  const details = page.locator('.documents-formats-details').first();
  await details.locator('summary').click();
  await expect(details.locator('.documents-formats-tech thead')).toContainText('Modifier dans Project OS');
  const techWord = page.locator('.documents-formats-tech tr[data-format="docx"][data-module="documents"]');
  await expect(techWord.locator('td[data-operation="edit"]')).toContainText('partiellement pris en charge : structure conservée — Titre, intertitres');
  await expect(techWord.locator('td[data-operation="distribute"]')).toContainText('partiellement pris en charge : fidèle — Geste « Exporter une copie… » du menu de la version : copie à l’identique');
  await page.getByLabel('Famille').selectOption({ label: 'Tableur' });
  await page.locator('.documents-formats-details').first().locator('summary').click();
  await expect(page.locator('.documents-formats-tech tr[data-format="xlsx"][data-module="documents"] td[data-operation="edit"]')).toContainText('partiellement pris en charge : structure conservée — Valeurs des cellules sans formule');
  await page.getByLabel('Famille').selectOption('all');

  // Textes visibles : aucun mot interdit (introduction, ligne des écarts, colonnes nouvelles).
  const texts = [await intro.innerText(), await blocking.innerText()];
  for (const op of ['edit', 'distribute']) texts.push(...(await page.locator(`.documents-formats-table td[data-operation="${op}"]`).allInnerTexts()));
  expect(motsInterdits(texts.join('\n'))).toEqual([]);
  expect(texts.join('\n')).not.toContain('Project OS'.replace(' ', ''));

  // 2. Recoupement : un classeur importé offre « Modifier dans Project OS » (Doc-G), comme un document Word ; « Ouvrir pour
  //    modifier » reste proposé.
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' })).id;
  const budget = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'tableur', 'note.xlsx'), title: 'Budget' });
  const courrier = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.docx'), title: 'Courrier' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Archives');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator(`.documents-row[data-item-ref="${budget.item.ref}"]`).click();
  const sheetView = page.locator(`.documents-document[data-document-ref="${budget.item.ref}"]`);
  await expect(sheetView.getByRole('button', { name: 'Ouvrir pour modifier' })).toBeVisible();
  await expect(sheetView.getByTestId('document-native')).toBeVisible();
  await expect(sheetView.getByRole('button', { name: 'Modifier dans Project OS' })).toBeVisible();
  // « Diffuser » : le bouton nommé par la case est sur la ligne de la version du classeur.
  await expect((await menuVersion(sheetView, 1)).getByTestId('document-export-copy')).toHaveText('Exporter une copie (.xlsx)…');
  await fermerMenu(page);
  await page.locator(`.documents-row[data-item-ref="${courrier.item.ref}"]`).click();
  const wordView = page.locator(`.documents-document[data-document-ref="${courrier.item.ref}"]`);
  await expect(wordView.getByRole('button', { name: 'Modifier dans Project OS' })).toBeVisible();
  await expect((await menuVersion(wordView, 1)).getByTestId('document-export-copy')).toHaveText('Exporter une copie (.docx)…');
  await fermerMenu(page);
  await app.close();
});
