/**
 * D-288, tranche deck-doc-g (vague 9 ; L2bis-B7 voie courte, T-PPTX sur un fichier produit par Project OS) — application construite :
 *
 * 1. Claire diffuse le point de juin en **diaporama** (« Diffuser… », « Diaporama (PPTX) ») : l'édition est rangée comme document.
 * 2. Dans « Documents », « Modifier dans Project OS » sur cette édition : aucune perte propre au fichier, aucun paragraphe verrouillé
 *    (hypothèse des repères FMT-PPTX réfutée : le diaporama produit n'en porte aucun).
 *    Le commentaire du point porte une valeur collée depuis une présentation repérée (caractères de repère invisibles) : sur la base,
 *    sa puce était verrouillée (« valeur repérée ») ; l'écrivain du produit retire désormais ces caractères.
 * 3. Elle corrige le titre de la première diapositive, cette puce et une cellule du tableau « Retards », puis « Enregistrer comme
 *    version 2 » : V2 porte les corrections ; V1, l'édition rattachée au point, est intacte à l'octet (empreinte du fichier diffusé).
 * Panne : pendant une seconde correction, Marie enregistre une version 3 (autre poste) : refus dit, brouillon gardé, reprise en
 * version 4, faite depuis la version 2 de Claire (la version 3 de Marie reste dans l'historique, non fusionnée).
 * Depuis b3-notes (CH-384), le titre de chaque diapositive est un espace réservé « titre » : l'éditeur le nomme « Titre de la
 * diapositive N » et numérote les paragraphes hors titre.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { valueMarkers } from '../../src/core/documents/pptx-divergence';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string; sha256: string }[] };
type Got = { annex?: { editions: { documentId: string; version: number; sha256: string; fileName: string }[] } };

test('diaporama d’un point diffusé puis corrigé dans Project OS : V2, original intact à l’octet ; version concurrente, reprise en V4', async () => {
  test.setTimeout(360_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  // Espace, méthode avec documents, projet « Tablettes », action en retard de Marie Martin, point de juin.
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.deckdocg', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.deckdocg', fields: {} });
  await api(page, 'people.add', { name: 'Marie Martin' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Marie Martin', echeance: '2027-06-01' } });
  const [open, close] = valueMarkers('pos:projet', 'abcdef012345');
  const point = await api<{ id: string }>(page, 'report.create', { projectId: project.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: `${open}Comité de juin${close}` });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Points d’avancement');

  // 1. « Diffuser… » en diaporama.
  const out = join(s.root, 'comite-juin.pptx');
  await stubSave(app, out);
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 15/06/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 15/06/2027' });
  await dialog.getByRole('radio', { name: 'Diaporama (PPTX)' }).check();
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();
  const edition = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions[0]!;
  const diffused = sha(out);
  expect(edition.sha256).toBe(diffused);
  const before = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  expect(before.versions.map((v) => v.version)).toEqual([1]);
  expect(sha(await versionLue(page, before.versions[0]!))).toBe(diffused);

  // 2. « Modifier dans Project OS » sur l'édition : rien de verrouillé, seules les pertes communes.
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator(`.documents-row[data-item-ref="${before.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${before.item.ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  const losses = editor.locator('[data-native-losses]');
  await expect(losses).toContainText('La disposition n’est pas recalculée');
  await expect(losses).not.toContainText('verrouillé');
  await expect(editor.getByTestId('native-slides')).toContainText('Tablettes — Rapport d’avancement');
  await editor.getByTestId('native-start').click();
  await expect(editor.getByTestId('native-slides')).not.toContainText('verrouillé');
  // Diapositive « Retards » du fichier diffusé (son rang dépend des parties du point) : tableau avec la ligne en retard.
  const n = Array.from({ length: 20 }, (_, i) => i + 1).find((i) => {
    try {
      const xml = readZipPart(out, `ppt/slides/slide${i}.xml`);
      return xml.includes('<a:tbl>') && xml.includes('Relancer le fournisseur');
    } catch {
      return false;
    }
  });
  expect(n).toBeDefined();

  // 3. Titre, puce du commentaire (valeur collée), cellule « Titre » de la ligne en retard ; « Enregistrer comme version 2 ».
  await expect(editor.getByLabel('Diapositive 2, paragraphe 2', { exact: true })).toHaveValue('Comité de juin');
  await editor.getByLabel('Titre de la diapositive 1', { exact: true }).fill('Tablettes — Comité de juin');
  await editor.getByLabel('Diapositive 2, paragraphe 2', { exact: true }).fill('Comité de juin : livraison confirmée');
  await editor.getByLabel(`Tableau 1 de la diapositive ${n}, ligne 2, colonne 2`).fill('Relancer le fournisseur (fait le 16/06)');
  await shot(page, 'mandat-deck-doc-g-01-saisie', { hideNotifications: true });
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor.getByTestId('native-slides')).toContainText('Relancer le fournisseur (fait le 16/06)');
  const v2 = await versionLue(page, (await api<Detail>(page, 'documents.get', { documentId: edition.documentId })).versions[1]!);
  expect(readZipPart(v2, 'ppt/slides/slide1.xml')).toContain('Tablettes — Comité de juin');
  expect(readZipPart(v2, 'ppt/slides/slide2.xml')).toContain('Comité de juin : livraison confirmée');
  expect(readZipPart(v2, `ppt/slides/slide${n}.xml`)).toContain('Relancer le fournisseur (fait le 16/06)');
  // Mise en forme du produit gardée (police, taille) dans la cellule réécrite.
  expect(readZipPart(v2, `ppt/slides/slide${n}.xml`)).toContain('<a:rPr lang="fr-FR" sz="1400"><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>Relancer le fournisseur (fait le 16/06)</a:t>');

  // Panne : seconde correction de Claire ; Marie enregistre une version 3 (autre poste, simulé par l'API) pendant la saisie.
  await editor.getByTestId('native-start').click();
  await editor.getByLabel('Diapositive 1, paragraphe 1', { exact: true }).fill('Point du 15/06/2027 · Météo : à surveiller · relu');
  await api(page, 'documents.saveNativeVersion', { documentId: edition.documentId, baseVersion: 2, blocks: [], slides: [{ part: `ppt/slides/slide${n}.xml`, paragraph: 0, text: 'Retards (version de Marie)' }] });
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="3"]');
  await expect(conflict).toContainText('est plus récente que la version 2 que vous modifiez : rien n’a été enregistré.');
  await expect(editor.getByLabel('Diapositive 1, paragraphe 1', { exact: true })).toHaveValue('Point du 15/06/2027 · Météo : à surveiller · relu');
  await shot(page, 'mandat-deck-doc-g-02-version-concurrente', { hideNotifications: true });
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 4' }).click();
  await expect(editor).toHaveAttribute('data-native-version', '4');

  const after = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  expect(after.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
  const v4 = await versionLue(page, after.versions[3]!);
  expect(readZipPart(v4, 'ppt/slides/slide1.xml')).toContain('Point du 15/06/2027 · Météo : à surveiller · relu');
  expect(readZipPart(v4, 'ppt/slides/slide1.xml')).toContain('Tablettes — Comité de juin');
  // Version 4 faite depuis la version 2 de Claire : la version 3 de Marie reste dans l'historique, non fusionnée.
  expect(readZipPart(await versionLue(page, after.versions[2]!), `ppt/slides/slide${n}.xml`)).toContain('Retards (version de Marie)');
  expect(readZipPart(v4, `ppt/slides/slide${n}.xml`)).not.toContain('version de Marie');
  expect(sha(await versionLue(page, after.versions[1]!))).toBe(after.versions[1]!.sha256);
  // Original intact à l'octet : V1 = fichier diffusé = édition rattachée au point, qui reste la version 1.
  expect(sha(await versionLue(page, after.versions[0]!))).toBe(diffused);
  const still = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions;
  expect(still.map((e) => [e.documentId, e.version, e.sha256])).toEqual([[edition.documentId, 1, diffused]]);
  await expect(editor.getByTestId('native-slides')).toContainText('Relancer le fournisseur (fait le 16/06)');
  await shot(page, 'mandat-deck-doc-g-03-version-4', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});
