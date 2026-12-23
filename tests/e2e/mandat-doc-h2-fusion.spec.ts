/**
 * D-288, tranche doc-h2 (S15-b, reste) — parcours d'écran du chef de projet sur l'application construite : le procès-verbal de recette a
 * un historique divergent, sans brouillon. V1 générée ; V2 (Claire : décision, réserve corrigée, date) ; V3 (retour du prestataire,
 * parti de V1 : signataires, réserve ajoutée, autre date) ; V4 (titre relu, sans rapport). Sur la page du document :
 * 1. Claire choisit **deux versions quelconques** (V1 et V3, non consécutives) et voit leurs différences (lecture seule) ;
 * 2. elle **fusionne V2 et V3** à partir de leur version commune V1 : repris d'un seul côté sans choix, la date (changée des deux
 *    côtés) à trancher, enregistrement grisé tant qu'elle n'a pas choisi ;
 * 3. panne : une version 5 arrive pendant la fusion → refus, rien d'écrit ; « Relire les versions » garde ses choix ; la fusion est
 *    enregistrée comme version 6, avec sa provenance (versions 2 et 3, version commune 1). Aucun programme tiers, aucune requête hors
 *    du poste. Dates fixes lointaines (2031).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { readPart } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';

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

type ItemLite = { id: string; ref: string };
type Block = { kind: string; label?: string; columns?: string[]; rows?: { cells: string[] }[] };
type Version = { id: string; version: number; absolutePath: string; note: string | null; sha256: string; merged?: { versions: number[]; common: number } };

test('mandat-doc-h2 — deux versions quelconques comparées, puis V2 et V3 fusionnées depuis V1 ; panne pendant la fusion ; version 6 avec sa provenance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return '';
    };
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Recette paie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette paie'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');

  // Préparation (API) : PV généré (V1), puis l'historique divergent.
  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  const templateId = (await api<{ id: string }>(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id })).id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  const e1 = await mk('execution', 'Exécution du calcul du net', { cas_test: t1.id, campagne: c1.id });
  const r1 = await mk('reserve', 'Bulletin de décembre à revoir', { campagne: c1.id });
  const g = await api<{ document: { item: { id: string; ref: string } } }>(page, 'documents.generate', {
    projectId,
    templateId,
    title: 'PV recette paie',
    restrictLists: [
      { typeKey: 'execution', itemIds: [e1.id] },
      { typeKey: 'reserve', itemIds: [r1.id] },
    ],
  });
  const documentId = g.document.item.id;
  const ref = g.document.item.ref;
  const v1 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const ri = v1.blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []))[1]!;
  const edit = (changes: (b: Block, i: number) => unknown) => v1.blocks.map((b, i) => changes(b, i) ?? { kind: 'keep', from: i });
  const field = (b: Block, i: number, label: string, text: string) => (b.kind === 'field' && b.label === label ? { kind: 'field', label, text, from: i } : undefined);
  // V2 (Claire) : décision, date, réserve corrigée.
  await api(page, 'documents.saveNativeVersion', {
    documentId,
    baseVersion: 1,
    note: 'Relecture de Claire',
    blocks: edit((b, i) => field(b, i, 'Décision', 'prononcée avec une réserve') ?? field(b, i, 'Date de la décision', '14/10/2031') ?? (i === ri ? { kind: 'table', from: i, columns: b.columns, rows: b.rows!.map((r, k) => ({ cells: r.cells.map((c, n) => (n === 1 ? 'Bulletin de décembre corrigé' : c)), from: k })) } : undefined)),
  });
  // V3 (prestataire, à partir de V1) : signataires, autre date, réserve ajoutée.
  await api(page, 'documents.saveNativeVersion', {
    documentId,
    baseVersion: 2,
    sourceVersion: 1,
    note: 'Retour du prestataire',
    blocks: edit((b, i) => field(b, i, 'Signataires', 'Marie Martin') ?? field(b, i, 'Date de la décision', '15/10/2031') ?? (i === ri ? { kind: 'table', from: i, columns: b.columns, rows: [...b.rows!.map((r, k) => ({ cells: r.cells, from: k })), { cells: b.columns!.map((_, c) => (c === 1 ? 'Virement de novembre en retard' : '')) }] } : undefined)),
  });
  // V4 : titre relu (à partir de V3), sans rapport avec la fusion.
  const v3 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 3, blocks: v3.blocks.map((_, i) => (i === 0 ? { kind: 'title', text: 'Procès-verbal de recette (relu)', from: 0 } : { kind: 'keep', from: i })) });
  const before = await api<{ versions: Version[] }>(page, 'documents.get', { documentId });
  expect(before.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);

  // 1. Page du document : deux versions quelconques (V1 et V3) comparées en lecture seule.
  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  const two = docView.getByTestId('documents-two-versions');
  await expect(two.getByRole('heading', { name: 'Comparer ou fusionner deux versions' })).toBeVisible();
  await two.getByTestId('two-versions-first').selectOption(before.versions[0]!.id);
  await two.getByTestId('two-versions-second').selectOption(before.versions[2]!.id);
  await two.getByTestId('two-versions-compare').click();
  const cmp = two.getByTestId('native-versions-compare');
  await expect(cmp.getByRole('heading', { name: 'Comparer la version 1 et la version 3 (lecture seule)' })).toBeVisible();
  await expect(cmp.getByTestId('native-versions-compare-summary')).toContainText('3 modifiés · 0 ajouté · 0 retiré');
  await expect(cmp.locator('[data-compare-row="added"]')).toContainText('Virement de novembre en retard');
  await expect(cmp.locator('[data-compare-side="after"]').filter({ hasText: 'Signataires' })).toContainText('Marie Martin');
  await shot(page, 'doch2-comparer-v1-v3');
  await cmp.getByRole('button', { name: 'Fermer la comparaison' }).click();
  await expect(cmp).toHaveCount(0);

  // 2. Fusion de V2 et V3 (version commune proposée : V1).
  await two.getByTestId('two-versions-first').selectOption(before.versions[1]!.id);
  await expect(two.getByTestId('two-versions-common')).toHaveValue('1');
  await two.getByTestId('two-versions-merge').click();
  const panel = two.getByTestId('native-merge');
  await expect(panel.getByRole('heading', { name: 'Fusionner la version 2 et la version 3 (version commune 1)' })).toBeVisible();
  await expect(panel.locator('[data-native-merge-later="4"]')).toContainText('La version 4 est plus récente que les deux versions fusionnées');
  await expect(panel.getByTestId('native-merge-summary')).toContainText('1 repris de la version 2');
  await expect(panel.getByTestId('native-merge-summary')).toContainText('1 conflit à trancher');
  await expect(panel.locator('[data-merge-status="mine"]')).toContainText('Décision : prononcée avec une réserve');
  await expect(panel.locator('[data-merge-status="theirs"]').filter({ hasText: 'Signataires' })).toContainText('Repris de la version 3');
  const table = panel.locator('[data-merge-kind="table"]');
  await expect(table.locator('[data-merge-row="mine"]')).toContainText('Bulletin de décembre corrigé');
  await expect(table.locator('[data-merge-row="theirs"]')).toContainText('Virement de novembre en retard');
  const dateConflict = panel.locator('fieldset[data-merge-conflict]');
  await expect(dateConflict).toHaveCount(1);
  await expect(dateConflict).toContainText('Modifié des deux côtés — à vous de choisir');
  await expect(dateConflict).toContainText('Date de la décision : 14/10/2031');
  await expect(dateConflict).toContainText('Date de la décision : 15/10/2031');
  await expect(dateConflict.getByRole('radio', { checked: true })).toHaveCount(0);
  const save = panel.getByTestId('native-merge-save');
  await expect(save).toHaveText('Enregistrer la fusion comme version 5');
  await expect(save).toBeDisabled();
  await expect(panel.getByTestId('native-merge-missing')).toContainText('Reste 1 choix à faire : rien n’est choisi à votre place.');
  await shot(page, 'doch2-fusion-conflit');
  await dateConflict.getByRole('radio', { name: 'Garder la version 2' }).check();
  await panel.getByTestId('native-merge-note').fill('Fusion relue avec Marie');
  await expect(save).toBeEnabled();

  // 3. Panne : une version 5 arrive pendant la fusion ; refus, rien d'écrit.
  const v4 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 4, blocks: v4.blocks.map((_, i) => ({ kind: 'keep', from: i })), note: 'Arrivée pendant la fusion' });
  await save.click();
  const newer = panel.locator('[data-native-merge-newer="5"]');
  await expect(newer).toContainText('La version 5 est arrivée pendant la fusion : rien n’a été enregistré.');
  await expect(newer).not.toContainText('brouillon');
  expect((await api<{ versions: Version[] }>(page, 'documents.get', { documentId })).versions).toHaveLength(5);
  await newer.getByRole('button', { name: 'Relire les versions (vos choix sont gardés)' }).click();
  await expect(newer).toHaveCount(0);
  await expect(save).toHaveText('Enregistrer la fusion comme version 6');
  await expect(dateConflict.getByRole('radio', { name: 'Garder la version 2' })).toBeChecked();
  await save.click();
  await expect(page.getByText('Version 6 enregistrée : fusion des versions 2 et 3 (les versions précédentes sont conservées)')).toBeVisible();
  const row6 = docView.locator('tr[data-version="6"]');
  await expect(row6).toContainText('Fusion dans Project OS des versions 2 et 3 (version commune 1) — Fusion relue avec Marie');
  await expect(row6.getByTestId('version-merged')).toHaveText('Fusion des versions 2 et 3');
  await expect(docView.getByTestId('version-merged')).toHaveCount(1);

  const detail = await api<{ versions: Version[] }>(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => v.version)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(detail.versions[5]!.merged).toEqual({ versions: [2, 3], common: 1 });
  expect(detail.versions.slice(0, 4).map((v) => v.sha256)).toEqual(before.versions.map((v) => v.sha256));
  const xml6 = readPart(await versionLue(page, detail.versions[5]!));
  for (const t of ['prononcée avec une réserve', '14/10/2031', 'Marie Martin', 'Bulletin de décembre corrigé', 'Virement de novembre en retard']) expect(xml6).toContain(t);
  expect(xml6).not.toContain('15/10/2031');
  expect(xml6).not.toContain('(relu)');
  await shot(page, 'doch2-fusion-v6');

  expect(await app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened)).toEqual([]);
  expect(requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});
