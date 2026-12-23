/**
 * D-288, tranche b3-editeur (vague 11 ; L2bis-B1, choix du diaporama gardés) — application construite :
 *
 * 1. Claire écrit sa note de l'orateur sur la « Météo » du point de juin (« Notes et images du diaporama… »), ferme le panneau, passe
 *    dans « Documents » et revient : la note est toujours là (gardée avec le point).
 * 2. Elle diffuse le point en diaporama (« Diffuser… », « Diaporama (PPTX) ») : le fichier diffusé porte sa note.
 * 3. Dans « Documents », « Modifier dans Project OS » sur l'édition : elle monte la « Météo » en tête, la duplique, retire la dernière
 *    diapositive et enregistre une version 2 ; la copie porte la note ; la version 1, rattachée au point, reste identique à l'octet au
 *    fichier diffusé.
 * Panne : pendant une seconde modification de l'ordre, Marie enregistre une version 3 (autre poste, simulé par l'API) : refus dit,
 * brouillon d'ordre gardé, reprise en version 4 faite depuis la version 2 de Claire.
 * 4. Retour au point : « Notes et images du diaporama… » montre la note de la diffusion, en lecture seule.
 *
 * Dépend du passage demandé à la coordination (contrat `documents.saveNativeVersion` : `slideOrder` ; service des documents ;
 * `NativeEditor` ; `reports/index.ts`).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { NativeDocument } from '../../src/core/contracts/api/documents';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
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
type Got = { annex?: { editions: { documentId: string; version: number; sha256: string }[] } };
const titles = (d: NativeDocument) => d.slides!.map((s) => s.paragraphs.find((p) => p.title)?.text ?? '');

test('diaporama d’un point : note gardée avec le point, diffusé, réordonné, dupliqué et allégé dans Project OS ; version concurrente ; note retrouvée', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.b3editeur', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.b3editeur', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01' } });
  const point = await api<{ id: string }>(page, 'report.create', { projectId: project.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: 'Comité de juin' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Points d’avancement');

  // 1. Note de la Météo, panneau fermé, onglet quitté puis rouvert : la note est gardée avec le point.
  const tab = page.getByTestId('reports-tab');
  const openChoices = () => tab.getByRole('button', { name: 'Notes et images du diaporama du point du 15/06/2027' }).click();
  await openChoices();
  const choices = tab.getByTestId('report-deck-choices');
  await choices.getByLabel('Notes de la diapositive « Météo »').fill('Insister sur la livraison de juin');
  await choices.getByRole('button', { name: 'Fermer' }).click();
  await expect(choices).toBeHidden();
  await ongletProjet(page, 'Documents', { exact: true });
  await ongletProjet(page, 'Points d’avancement');
  await openChoices();
  await expect(choices.getByLabel('Notes de la diapositive « Météo »')).toHaveValue('Insister sur la livraison de juin');
  await choices.getByRole('button', { name: 'Fermer' }).click();

  // 2. « Diffuser… » en diaporama : la note est dans le fichier diffusé (sans rouvrir le panneau).
  const out = join(s.root, 'comite-juin.pptx');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 15/06/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 15/06/2027' });
  await dialog.getByRole('radio', { name: 'Diaporama (PPTX)' }).check();
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  const diffused = sha(out);
  const edition = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions[0]!;
  expect(edition.sha256).toBe(diffused);
  expect(slideNotes(out)[1]).toBe('Insister sur la livraison de juin');
  const v1 = await api<NativeDocument>(page, 'documents.readNative', { documentId: edition.documentId });
  const start = titles(v1);
  expect(start[1]).toBe('Météo');
  const count = start.length;

  // 3. « Modifier dans Project OS » : Météo montée en tête, dupliquée, dernière diapositive retirée ; version 2.
  const before = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator(`.documents-row[data-item-ref="${before.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${before.item.ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await editor.getByTestId('native-start').click();
  await expect(editor.getByTestId('native-slides')).not.toContainText('verrouillée pour la duplication');
  await editor.getByRole('button', { name: 'Monter la diapositive 2', exact: true }).click();
  await expect(editor.getByLabel('Titre de la diapositive 1', { exact: true })).toHaveValue('Météo');
  await editor.getByRole('button', { name: 'Dupliquer la diapositive 1', exact: true }).click();
  await expect(editor.locator('[data-native-slide="2"]')).toContainText('copie de la diapositive 2 de la version lue');
  await editor.getByRole('button', { name: `Retirer la diapositive ${count + 1}`, exact: true }).click();
  await expect(editor.locator('[data-native-removed]')).toContainText(`Diapositive ${count} de la version lue`);
  await shot(page, 'mandat-b3-editeur-01-ordre', { hideNotifications: true });
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  const v2 = await api<NativeDocument>(page, 'documents.readNative', { documentId: edition.documentId });
  expect(titles(v2)).toEqual(['Météo', 'Météo', start[0], ...start.slice(2, -1)]);
  expect(v2.slides![1]!.notes.map((p) => p.text)).toEqual(['Insister sur la livraison de juin']);
  const afterV2 = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  expect(slideNotes(await versionLue(page, afterV2.versions[1]!)).slice(0, 2)).toEqual(['Insister sur la livraison de juin', 'Insister sur la livraison de juin']);
  expect(sha(await versionLue(page, afterV2.versions[0]!))).toBe(diffused);

  // Panne : seconde modification (retrait de la copie) ; Marie enregistre une version 3 pendant ce temps.
  await editor.getByTestId('native-start').click();
  await editor.getByRole('button', { name: 'Retirer la diapositive 2', exact: true }).click();
  await api(page, 'documents.saveNativeVersion', { documentId: edition.documentId, baseVersion: 2, blocks: [], slides: [{ part: v2.slides![2]!.part, paragraph: v2.slides![2]!.paragraphs.find((p) => p.title)!.paragraph, text: 'Ouverture (version de Marie)' }] });
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="3"]');
  await expect(conflict).toContainText('est plus récente que la version 2 que vous modifiez : rien n’a été enregistré.');
  await expect(editor.locator('[data-native-removed]')).toContainText('Diapositive 2 de la version lue');
  await shot(page, 'mandat-b3-editeur-02-version-concurrente', { hideNotifications: true });
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 4' }).click();
  await expect(editor).toHaveAttribute('data-native-version', '4');
  const v4 = await api<NativeDocument>(page, 'documents.readNative', { documentId: edition.documentId });
  expect(titles(v4)).toEqual(['Météo', start[0], ...start.slice(2, -1)]);
  const v3 = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  expect(v3.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
  expect(sha(await versionLue(page, v3.versions[0]!))).toBe(diffused);
  const still = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions;
  expect(still.map((e) => [e.documentId, e.version, e.sha256])).toEqual([[edition.documentId, 1, diffused]]);

  // 4. Retour au point : la note de la diffusion, en lecture seule.
  await ongletProjet(page, 'Points d’avancement');
  await openChoices();
  await expect(choices).toHaveAttribute('data-deck-frozen', '');
  await expect(choices.locator('[data-deck-frozen-note="meteo"]')).toContainText('Insister sur la livraison de juin');
  await expect(choices.getByRole('textbox')).toHaveCount(0);
  await shot(page, 'mandat-b3-editeur-03-choix-de-la-diffusion', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});
