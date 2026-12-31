/**
 * Chantier L, mission 3, point 4 — export des vues de la méthode (`documents.exportView`, UC-16, fin de FMT-2) par
 * l'API réelle : la table exportée est celle de l'écran (règle unique du noyau `viewTable`, mêmes options), colonnes
 * calculées par les modules comprises ; `.xlsx`, `.ods` et `.csv` relus par les lecteurs du produit ; valeurs en texte,
 * formules neutralisées ; refus expliqués (vue inconnue, fichier existant, dossier de l'espace).
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { parseCsv } from '../../src/core/imports/csv';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { hasXml10ForbiddenChar, parseXml } from '../../src/core/documents/xml';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewTable, type ViewTableOptions } from '../../src/core/domain/view-table';
import { readOdsSheets } from '../../src/core/spreadsheets/ods';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

/** Méthode de test : vue « Actions » de la méthode simple, et une vue des notes avec la colonne calculée « À examiner ». */
function method(): MethodDefinition {
  const def = noteMethod();
  def.views.push({ key: 'notes', label: 'Notes : suivi', kind: 'list', typeKeys: ['note'], columns: ['ref', 'title', 'state', 'redacteur', 'documents.review'] });
  // Vue sans la colonne calculée : le tri peut porter sur elle quand même (MU2).
  def.views.push({ key: 'notes_courte', label: 'Notes', kind: 'list', typeKeys: ['note'], columns: ['ref', 'title'] });
  def.views.push({ key: 'actions_detail', label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15', priorite: 'haute' } });
  // Titre qui ressemble à une formule : jamais exécuté par le tableur.
  await app.call('items.create', { projectId, typeKey: 'action', title: '=SOMME(A1;A2)', fields: { echeance: '2026-11-02' } });
  const done = await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier', fields: {} });
  const started = await app.call('items.transition', { id: done.id, rev: done.rev, to: 'en_cours' });
  await app.call('items.transition', { id: started.id, rev: started.rev, to: 'terminee' });
  await app.call('items.create', { projectId, typeKey: 'note', title: 'Note de cadrage', fields: {} });
});
afterEach(() => env.cleanup());

/** Table attendue : la règle du noyau, sur les données lues par l'API (comme l'écran). */
async function expected(viewKey: string, options: ViewTableOptions = DEFAULT_VIEW_TABLE_OPTIONS) {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const view = def.views.find((v) => v.key === viewKey)!;
  const items = await app.call('items.list', { projectId, typeKeys: view.typeKeys });
  const keys = [...new Set([...(view.columns ?? []), options.sort.key])].filter((c) => c.includes('.'));
  const cells = keys.length ? await app.call('projects.columnValues', { projectId, keys }) : null;
  const t = viewTable(def, view, items, options, cells);
  return [t.columns.map((c) => c.label), ...t.rows.map((r) => r.cells)];
}

const csvTable = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const xlsxTable = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = zipEntries(file).find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return { xml: sheet, rows: readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells) };
};
const odsTable = (file: string) => {
  const content = zipEntries(file).find((e) => e.name === 'content.xml')!.data.toString('utf8');
  return { xml: content, rows: readOdsSheets(parseXml(content))[0]!.result.records.map((r) => r.cells) };
};
/** Dans un classeur, une date est une vraie date (D-1402) : le lecteur la rend « AAAA-MM-JJ ». */
const dated = (rows: string[][]) => rows.map((r) => r.map((c) => c.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1')));
/** Cellules vides de fin de ligne retirées (un lecteur ne rend pas toujours les cellules vides finales). */
const trim = (rows: string[][]) => rows.map((r) => {
  const c = [...r];
  while (c.length && c[c.length - 1] === '') c.pop();
  return c;
});

describe('export d’une vue de la méthode (documents.exportView)', () => {
  it('CSV : table de l’écran, formules neutralisées par l’apostrophe, BOM et « ; » (formats:csv:export)', async () => {
    const target = join(env.root, 'actions.csv');
    const r = await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'csv', columns: 6, rows: 3 });
    const want = await expected('actions');
    expect(want[0]).toEqual(['Réf.', 'Titre', 'Statut', 'Responsable', 'Priorité', 'Échéance']);
    const raw = readFileSync(target, 'utf8');
    expect(raw.startsWith('﻿')).toBe(true);
    expect(raw).toContain('"\'=SOMME(A1;A2)"');
    // Relu : même table que l'écran, à l'apostrophe de neutralisation près.
    expect(trim(csvTable(target).map((row) => row.map((c) => c.replace(/^'(?=[=+\-@])/, ''))))).toEqual(trim(want));
    expect(want.flat()).toContain('Terminée');
  });

  it('XLSX : une feuille, aucune formule, mêmes valeurs que l’écran (formats:xlsx:export)', async () => {
    const target = join(env.root, 'actions.xlsx');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: target });
    const { xml, rows } = xlsxTable(target);
    expect(xml).not.toMatch(/<f[\s>]/);
    expect(xml).toContain('=SOMME(A1;A2)');
    expect(trim(rows)).toEqual(trim(dated(await expected('actions'))));
    expect(zipEntries(target)[0]!.name).toBe('[Content_Types].xml');
    expect(zipEntries(target).find((e) => e.name === 'xl/workbook.xml')!.data.toString('utf8')).toContain('name="Actions"');
  });

  it('ODS : une feuille ODF, aucune formule, en-tête en gras, mêmes valeurs que l’écran (formats:ods:export)', async () => {
    const target = join(env.root, 'actions.ods');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'ods', targetPath: target });
    const { xml, rows } = odsTable(target);
    expect(xml).not.toContain('table:formula');
    expect(xml).toContain('office:value-type="string"');
    expect(trim(rows)).toEqual(trim(dated(await expected('actions'))));
    const entries = zipEntries(target);
    expect(entries[0]).toMatchObject({ name: 'mimetype', method: 0 });
    expect(entries[0]!.data.toString()).toBe('application/vnd.oasis.opendocument.spreadsheet');
    // Aucune métadonnée identifiante dans le fichier produit.
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });

  it('options de l’écran reprises : recherche, terminés masqués, tri descendant (formats:xlsx:export, formats:csv:export)', async () => {
    const options: ViewTableOptions = { query: '', hideClosed: true, sort: { key: 'title', dir: -1 } };
    const target = join(env.root, 'filtre.csv');
    const r = await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: target, options });
    expect(r.rows).toBe(2);
    const want = await expected('actions', options);
    expect(want.flat()).not.toContain('Rédiger le cahier');
    expect(trim(csvTable(target).map((row) => row.map((c) => c.replace(/^'(?=[=+\-@])/, ''))))).toEqual(trim(want));
    const q = join(env.root, 'recherche.xlsx');
    expect((await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: q, options: { ...options, query: 'recenser' } })).rows).toBe(1);
  });

  it('liste regroupée : les lignes suivent l’ordre des groupes, un élément à deux étiquettes une seule fois (D-561)', async () => {
    const items = await app.call('items.list', { projectId, typeKeys: ['action'] });
    const by = (title: string) => items.find((i) => i.title === title)!;
    const { labels } = await app.call('label.create', { projectId, name: 'Urgent', color: 'rouge' });
    const both = (await app.call('label.create', { projectId, name: 'Zone', color: 'bleu' })).labels.find((l) => l.name === 'Zone')!;
    for (const id of [labels[0]!.id, both.id]) await app.call('label.setOnCards', { projectId, labelId: id, itemIds: [by('Rédiger le cahier').id], attached: true });
    const target = join(env.root, 'groupes.csv');
    const options: ViewTableOptions = { query: '', hideClosed: false, sort: { key: 'ref', dir: 1 } };
    const refs = async (groupBy?: string) => {
      const r = await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: target, overwrite: true, options: { ...options, ...(groupBy ? { groupBy } : {}) } } as never);
      expect(r.rows).toBe(3);
      return csvTable(target).slice(1).map((row) => row[0]);
    };
    const [a, b, c] = ['Recenser les besoins', '=SOMME(A1;A2)', 'Rédiger le cahier'].map((t) => by(t).ref);
    expect(await refs()).toEqual([a, b, c]);
    expect(await refs('label')).toEqual([c, a, b]);
  });

  it('colonne calculée par un module (« À examiner » des documents) exportée comme à l’écran (formats:ods:export)', async () => {
    // Document géré dont le fichier de travail est modifié hors application : la colonne calculée a une valeur.
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), title: 'Note reçue' });
    const open = await app.call('documents.pathToOpen', { documentId: d.item.id });
    copyFileSync(join(CORPUS_DIR, 'texte', 'macros.odt'), open.path);
    const target = join(env.root, 'notes.ods');
    const r = await app.call('documents.exportView', { projectId, viewKey: 'notes', format: 'ods', targetPath: target });
    expect(r.columns).toBe(5);
    const want = await expected('notes');
    // En-tête de la colonne calculée : son libellé (celui de l'écran), jamais la clé technique.
    expect(want[0]![4]).not.toBe('documents.review');
    expect(want[0]![4]!.length).toBeGreaterThan(0);
    expect(trim(odsTable(target).rows)).toEqual(trim(want));
    expect(odsTable(target).rows.find((row) => row[1] === 'Note reçue')![4]).toBe('Modifié hors application');
  });

  it('refus expliqués, rien d’écrit : vue inconnue, fichier existant, dossier de l’espace', async () => {
    await expect(app.call('documents.exportView', { projectId, viewKey: 'inconnue', format: 'csv', targetPath: join(env.root, 'x.csv') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const target = join(env.root, 'deja.csv');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: target });
    const before = readFileSync(target);
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target).equals(before)).toBe(true);
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: join(wsDir, 'vue.csv') })).rejects.toMatchObject({ code: expect.any(String) });
  });
});

describe('relance 1 de la mission 3 (M3-L-1, M3-L-2, M3-L-4, M3-L-7)', () => {
  it('M3-L-1 : un « .part » de l’utilisateur à côté de la cible est conservé ; dossier absent refusé, rien d’écrit (aide commune R-41) (formats:xlsx:export)', async () => {
    for (const format of ['xlsx', 'ods'] as const) {
      const target = join(env.root, `voisin.${format}`);
      writeFileSync(`${target}.part`, 'fichier de l’utilisateur');
      await app.call('documents.exportView', { projectId, viewKey: 'actions', format, targetPath: target });
      expect(readFileSync(`${target}.part`, 'utf8')).toBe('fichier de l’utilisateur');
      expect(existsSync(target)).toBe(true);
      const nested = join(env.root, 'absent', format, `vue.${format}`);
      await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format, targetPath: nested })).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(existsSync(join(env.root, 'absent'))).toBe(false);
    }
    // Aucun temporaire laissé.
    expect(readdirSync(env.root).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('M3-L-7 : refus « dossier de l’espace » : rien d’écrit', async () => {
    const before = readdirSync(wsDir).sort();
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'ods', targetPath: join(wsDir, 'vue.ods') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(wsDir).sort()).toEqual(before);
  });

  it('M3-L-7 (MU2) : tri sur une colonne calculée non affichée : ordre de l’écran (formats:csv:export)', async () => {
    const a = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), title: 'Note A' });
    await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), title: 'Note B' });
    copyFileSync(join(CORPUS_DIR, 'texte', 'macros.odt'), (await app.call('documents.pathToOpen', { documentId: a.item.id })).path);
    for (const dir of [1, -1] as const) {
      const options: ViewTableOptions = { query: '', hideClosed: false, sort: { key: 'documents.review', dir } };
      const target = join(env.root, `tri-${dir}.csv`);
      await app.call('documents.exportView', { projectId, viewKey: 'notes_courte', format: 'csv', targetPath: target, options });
      const want = await expected('notes_courte', options);
      expect(csvTable(target)).toEqual(want);
    }
    // L'ordre dépend bien de la colonne calculée : seule « Note A » porte une valeur (à examiner). D-611 : une case sans valeur reste
    // en dernier dans les deux sens, donc « Note A » vient d'abord les deux fois, alors que la vue sans ce tri commence autrement.
    for (const dir of [1, -1]) expect(csvTable(join(env.root, `tri-${dir}.csv`))[1]![1]).toBe('Note A');
    expect((await expected('notes_courte', { query: '', hideClosed: false, sort: { key: 'title', dir: -1 } }))[1]![1]).not.toBe('Note A');
  });

  it('M3-L-2, M3-L-4 : caractères interdits en XML 1.0 et cellule de plus de 32 767 caractères (formats:ods:export, formats:xlsx:export)', async () => {
    const long = 'x'.repeat(40_000);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Contrôles', fields: { description: `Ligne\u000Bmanuelle\u0001et\u000Csaut` } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Longue', fields: { description: long } });
    const ods = join(env.root, 'controle.ods');
    const r1 = await app.call('documents.exportView', { projectId, viewKey: 'actions_detail', format: 'ods', targetPath: ods });
    expect(r1.truncated).toBe(1);
    const content = zipEntries(ods).find((e) => e.name === 'content.xml')!.data.toString('utf8');
    expect(hasXml10ForbiddenChar(content)).toBe(false);
    expect(content).toContain('Ligne<text:line-break/>manuelle');
    expect(odsTable(ods).rows.some((row) => row.includes('x'.repeat(32_767)))).toBe(true);
    const xlsx = join(env.root, 'controle.xlsx');
    const r2 = await app.call('documents.exportView', { projectId, viewKey: 'actions_detail', format: 'xlsx', targetPath: xlsx });
    expect(r2.truncated).toBe(1);
    const sheet = xlsxTable(xlsx);
    expect(hasXml10ForbiddenChar(sheet.xml)).toBe(false);
    expect(sheet.rows.some((row) => row.includes('x'.repeat(32_767)))).toBe(true);
    expect(sheet.rows.some((row) => row.includes(long))).toBe(false);
    const csv = join(env.root, 'controle.csv');
    expect((await app.call('documents.exportView', { projectId, viewKey: 'actions_detail', format: 'csv', targetPath: csv })).truncated).toBe(0);
    expect(readFileSync(csv, 'utf8')).toContain(long);
  });
});

