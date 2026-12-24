/**
 * D-288, tranche Doc-H (S15-b) — parcours d'écran du chef de projet sur l'application construite : deux brouillons concurrents du
 * procès-verbal de recette. Pendant que la personne complète la décision, les signataires et une réserve dans « Modifier dans
 * Project OS », un autre auteur enregistre la version 2 (signataires, date, réserve ajoutée). L'enregistrement est refusé ;
 * « Comparer et fusionner » montre bloc par bloc ce qui est repris de chaque côté et le seul conflit (signataires) ; rien n'est
 * enregistrable tant qu'il n'est pas tranché ; la personne choisit, puis la version 3 est enregistrée : décision et réserve corrigée
 * du brouillon, date, signataires et réserve ajoutée de la version 2 ; V1 et V2 intactes. Aucun programme tiers, aucune requête
 * hors du poste. Dates fixes lointaines (2031).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { copyFileSync, mkdirSync } from 'node:fs';
import { editDocx, readPart } from '../fixtures/documents/docx-builder';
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
type Version = { id: string; version: number; absolutePath: string; note: string | null };

test('mandat-doc-h — deux brouillons concurrents : refus, « Comparer et fusionner », conflit tranché par la personne, version 3 enregistrée', async () => {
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
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');

  // Préparation (API) : PV de recette généré (V1).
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

  // 1. Mon brouillon : décision, signataires, réserve corrigée.
  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await editor.getByTestId('native-start').click();
  await editor.getByLabel('Décision', { exact: true }).fill('prononcée avec deux réserves');
  await editor.getByLabel('Signataires', { exact: true }).fill('Camille Martin, cheffe de projet');
  const reservesTable = editor.locator('[data-native-table]').nth(1);
  const n = Number(await reservesTable.getAttribute('data-native-table')) + 1;
  await reservesTable.getByLabel(`Intitulé — ligne 1 du tableau ${n}`).fill('Bulletin de décembre corrigé');

  // 2. Pendant ce temps, un autre auteur enregistre la version 2 à partir de la version 1.
  const v1 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const ri = v1.blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []))[1]!;
  const other = v1.blocks.map((b, i) => {
    if (b.kind === 'field' && b.label === 'Signataires') return { kind: 'field', label: 'Signataires', text: 'Lucie Bernard', from: i };
    if (b.kind === 'field' && b.label === 'Date de la décision') return { kind: 'field', label: 'Date de la décision', text: '14/10/2031', from: i };
    if (i === ri) return { kind: 'table', from: i, columns: b.columns, rows: [...b.rows!.map((r, k) => ({ cells: r.cells, from: k })), { cells: b.columns!.map((_, c) => (c === 1 ? 'Virement de novembre en retard' : '')) }] };
    return { kind: 'keep', from: i };
  });
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: other });

  // 3. Refus : rien n'est enregistré, le brouillon reste.
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="2"]');
  await expect(conflict).toContainText('La version 2 (ajoutée par Camille) est plus récente que la version 1 que vous modifiez : rien n’a été enregistré.');

  // 4. « Comparer et fusionner » : bloc par bloc.
  await conflict.getByRole('button', { name: 'Comparer et fusionner' }).click();
  const panel = editor.getByTestId('native-merge');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Comparer et fusionner — mon brouillon (à partir de la version 1) et la version 2' })).toBeVisible();
  await expect(panel.getByTestId('native-merge-summary')).toContainText('1 repris de mon brouillon');
  await expect(panel.getByTestId('native-merge-summary')).toContainText('1 conflit à trancher');
  const decision = panel.locator('[data-merge-status="mine"]');
  await expect(decision).toContainText('Repris de mon brouillon');
  await expect(decision).toContainText('Décision : prononcée avec deux réserves');
  const date = panel.locator('[data-merge-status="theirs"]').filter({ hasText: 'Date de la décision' });
  await expect(date).toContainText('Repris de la version 2');
  await expect(date).toContainText('14/10/2031');
  const table = panel.locator('[data-merge-kind="table"]');
  await expect(table.locator('[data-merge-row="mine"]')).toContainText('Bulletin de décembre corrigé');
  await expect(table.locator('[data-merge-row="theirs"]')).toContainText('Virement de novembre en retard');
  // Le conflit : jamais tranché à la place de la personne.
  const signataires = panel.locator('fieldset[data-merge-conflict]');
  await expect(signataires).toHaveCount(1);
  await expect(signataires).toContainText('Modifié des deux côtés — à vous de choisir');
  await expect(signataires).toContainText('Signataires : Camille Martin, cheffe de projet');
  await expect(signataires).toContainText('Signataires : Lucie Bernard');
  await expect(signataires.getByRole('radio', { checked: true })).toHaveCount(0);
  const save = panel.getByTestId('native-merge-save');
  await expect(save).toHaveText('Enregistrer la fusion comme version 3');
  await expect(save).toBeDisabled();
  await expect(panel.getByTestId('native-merge-missing')).toContainText('Reste 1 choix à faire');
  await shot(page, 'doch-fusion-conflit');

  // 5. La personne choisit la version 2 pour les signataires, puis enregistre la version 3.
  await signataires.getByRole('radio', { name: 'Garder la version 2' }).check();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Version 3 enregistrée : fusion de votre brouillon et de la version 2 (les versions précédentes sont conservées)')).toBeVisible();
  await expect(docView.locator('tr[data-version="3"]')).toBeVisible();
  await expect(page.getByTestId('native-editor')).toHaveAttribute('data-native-version', '3');

  const detail = await api<{ versions: Version[] }>(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => v.version)).toEqual([1, 2, 3]);
  expect(detail.versions[2]!.note).toBe('Modifiée dans Project OS — Fusion d’un brouillon (à partir de la version 1) et de la version 2');
  const xml3 = readPart(await versionLue(page, detail.versions[2]!));
  for (const t of ['prononcée avec deux réserves', '14/10/2031', 'Lucie Bernard', 'Bulletin de décembre corrigé', 'Virement de novembre en retard']) expect(xml3).toContain(t);
  expect(xml3).not.toContain('Camille Martin, cheffe de projet');
  expect(readPart(await versionLue(page, detail.versions[1]!))).not.toContain('prononcée avec deux réserves');
  expect(readPart(await versionLue(page, detail.versions[0]!))).not.toContain('Lucie Bernard');
  await shot(page, 'doch-fusion-v3');

  expect(await app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened)).toEqual([]);
  expect(requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});

/**
 * Panne : une troisième version arrive **pendant** la fusion. « Enregistrer la fusion » est refusé, rien n'est écrit ; « Comparer de
 * nouveau avec la version 3 » relance la comparaison avec le même brouillon ; après un nouveau choix, la version 4 réunit tout.
 */
test('mandat-doc-h — panne : version arrivée pendant la fusion, refus sans écriture, nouvelle comparaison, version 4', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Recette paie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette paie'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');
  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  const templateId = (await api<{ id: string }>(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id })).id;
  const g = await api<{ document: { item: { id: string; ref: string } } }>(page, 'documents.generate', { projectId, templateId, title: 'PV recette paie' });
  const documentId = g.document.item.id;
  const ref = g.document.item.ref;

  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await editor.getByTestId('native-start').click();
  await editor.getByLabel('Signataires', { exact: true }).fill('Camille Martin, cheffe de projet');
  await editor.getByLabel('Décision', { exact: true }).fill('prononcée sans réserve');

  const v1 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const sig = v1.blocks.findIndex((b) => b.kind === 'field' && b.label === 'Signataires');
  const keep = (blocks: Block[]) => blocks.map((_, i) => ({ kind: 'keep', from: i }) as Record<string, unknown>);
  const v2edits = keep(v1.blocks);
  v2edits[sig] = { kind: 'field', label: 'Signataires', text: 'Lucie Bernard', from: sig };
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: v2edits });
  await editor.getByTestId('native-save').click();
  await editor.locator('[data-native-conflict="2"]').getByRole('button', { name: 'Comparer et fusionner' }).click();
  let panel = editor.getByTestId('native-merge');
  await panel.locator('fieldset[data-merge-conflict]').getByRole('radio', { name: 'Garder mon brouillon' }).check();

  // Une version 3 arrive pendant la fusion (date de la décision saisie par un autre auteur).
  const v2 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const date = v2.blocks.findIndex((b) => b.kind === 'field' && b.label === 'Date de la décision');
  const v3edits = keep(v2.blocks);
  v3edits[date] = { kind: 'field', label: 'Date de la décision', text: '20/10/2031', from: date };
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: v3edits });
  await panel.getByTestId('native-merge-save').click();
  const newer = panel.locator('[data-native-merge-newer="3"]');
  await expect(newer).toContainText('La version 3 (ajoutée par Camille) est plus récente');
  expect((await api<{ versions: Version[] }>(page, 'documents.get', { documentId })).versions.map((v) => v.version)).toEqual([1, 2, 3]);
  await shot(page, 'doch-fusion-panne');

  // Nouvelle comparaison : même brouillon, version arrivée = 3 ; le choix est redemandé.
  await newer.getByRole('button', { name: 'Comparer de nouveau avec la version 3' }).click();
  panel = editor.getByTestId('native-merge');
  await expect(panel).toHaveAttribute('data-merge-theirs', '3');
  await expect(panel.getByTestId('native-merge-save')).toBeDisabled();
  await expect(panel.locator('[data-merge-status="theirs"]').filter({ hasText: 'Date de la décision' })).toContainText('20/10/2031');
  await panel.locator('fieldset[data-merge-conflict]').getByRole('radio', { name: 'Garder mon brouillon' }).check();
  await panel.getByTestId('native-merge-save').click();
  await expect(page.getByText('Version 4 enregistrée : fusion de votre brouillon et de la version 3 (les versions précédentes sont conservées)')).toBeVisible();
  const detail = await api<{ versions: Version[] }>(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
  const xml4 = readPart(await versionLue(page, detail.versions[3]!));
  for (const t of ['Camille Martin, cheffe de projet', 'prononcée sans réserve', '20/10/2031']) expect(xml4).toContain(t);
  expect(xml4).not.toContain('Lucie Bernard');
  expect(readPart(await versionLue(page, detail.versions[2]!))).toContain('Lucie Bernard');
  await app.close();
});

/**
 * Cas courant de la V1 (D-289 : un poste, sans serveur) : une version **reçue** (fichier du prestataire importé comme version 2) est
 * comparée à la précédente, en lecture seule, depuis la lecture de la version dans Project OS : bloc par bloc, puis ligne par ligne
 * dans le tableau des réserves. Rien n'est écrit ; la comparaison se referme.
 */
test('mandat-doc-h — version reçue : « Comparer avec la version 1 » en lecture seule, ligne modifiée montrée avant et après', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByLabel('Nom de l’Espace de travail').fill('Recette paie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette paie'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');
  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  const templateId = (await api<{ id: string }>(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id })).id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const r1 = await mk('reserve', 'Bulletin de décembre à revoir', { campagne: c1.id });
  const g = await api<{ document: { item: { id: string; ref: string } } }>(page, 'documents.generate', { projectId, templateId, title: 'PV recette paie', restrictLists: [{ typeKey: 'reserve', itemIds: [r1.id] }] });
  const documentId = g.document.item.id;
  const ref = g.document.item.ref;

  // Le fichier du prestataire est reçu puis importé comme version 2 (une réserve reformulée).
  const v1 = (await api<{ versions: Version[] }>(page, 'documents.get', { documentId })).versions[0]!;
  const received = join(s.root, 'recu', 'PV recette paie (prestataire).docx');
  mkdirSync(join(received, '..'), { recursive: true });
  copyFileSync(await versionLue(page, v1), received);
  editDocx(received, (xml, name) => (name === 'word/document.xml' ? xml.replace('Bulletin de décembre à revoir', 'Bulletin de décembre refait par le prestataire') : xml));
  await api(page, 'documents.importVersion', { documentId, sourcePath: received, note: 'Retour du prestataire' });

  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await editor.getByTestId('native-menu').click();
  await editor.getByTestId('native-compare-open').click();
  const panel = editor.getByTestId('native-compare');
  await expect(panel.getByRole('heading', { name: 'Comparer la version 1 et la version 2 (lecture seule)' })).toBeVisible();
  await expect(panel.getByTestId('native-compare-summary')).toContainText('1 modifié');
  await expect(panel.getByTestId('native-compare-summary')).toContainText('0 ajouté');
  await expect(panel.getByTestId('native-compare-summary')).toContainText('0 retiré');
  const changed = panel.locator('[data-compare-status="changed"]');
  await expect(changed).toHaveCount(1);
  await expect(changed).toContainText('Modifié dans la version 2');
  const row = changed.locator('tr[data-compare-row="changed"]');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Bulletin de décembre à revoir');
  await expect(row).toContainText('Bulletin de décembre refait par le prestataire');
  // Lecture seule : aucun choix, aucun enregistrement.
  await expect(panel.getByRole('radio')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /Enregistrer/ })).toHaveCount(0);
  await shot(page, 'doch-comparer-version-recue');
  await panel.getByRole('button', { name: 'Fermer la comparaison' }).click();
  await expect(editor.getByTestId('native-compare')).toHaveCount(0);
  expect((await api<{ versions: Version[] }>(page, 'documents.get', { documentId })).versions.map((v) => v.version)).toEqual([1, 2]);
  expect(requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});
