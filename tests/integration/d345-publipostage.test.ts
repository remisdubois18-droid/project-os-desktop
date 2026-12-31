/**
 * D-345 (audit du 2026-12-11, US-052 / FUN-12) : générer un document par ligne d'une liste (publipostage), par l'API réelle.
 * Critère d'acceptation : 20 documents d'un modèle sur une liste en une action (un seul lot, toutes les lignes ou aucune).
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MergeList } from '../../src/core/contracts/api/documents-merge';
import { mergeRowValues, mergeTitle } from '../../src/core/documents/merge-list';
import { LIST_COLUMN_LABEL, LIST_COLUMN_SOURCE } from '../../src/core/documents/sources';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeZip } from '../fixtures/formats/odf-builder';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;

const COURRIER = [p('Madame, Monsieur {{Nom}},'), p('{{Adresse}}'), p('{{Code_postal}} {{Ville}}'), p('Projet : {{projet}}'), p('Objet : {{objet}}')].join('');
const BINDINGS = [
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Note — Référence' },
  ...['Nom', 'Adresse', 'Code_postal', 'Ville', 'objet'].map((slot) => ({ slot, kind: 'scalar', source: LIST_COLUMN_SOURCE, label: LIST_COLUMN_LABEL })),
] as unknown as Binding[];

const HEADERS = ['Nom', 'Adresse', 'Code postal', 'Ville', 'Téléphone'];
const person = (i: number) => [`Destinataire ${i}`, `${i} rue des Lilas`, `01${String(100 + i)}`, 'Exempleville', `04 70 00 00 ${String(i).padStart(2, '0')}`];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Courrier.docx'), COURRIER), name: 'Courrier', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: BINDINGS });
  templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
});
afterEach(() => env.cleanup());

function xlsxList(rows: (string | null)[][], name = 'destinataires.xlsx'): string {
  const path = join(env.root, name);
  writeXlsx(path, [{ name: 'Destinataires', rows: [HEADERS, ...rows] }]);
  return path;
}

/** Toutes les lignes de la liste, dans un seul lot (comme l'écran « Générer depuis une liste »). */
async function generateAll(list: MergeList): Promise<{ ok: boolean; ids: string[]; error?: string }> {
  const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
  const ids: string[] = [];
  for (const row of list.rows) {
    const r = await app.invoke(
      'documents.generateMerged',
      { projectId, templateId, title: mergeTitle('Courrier', row.cells, 0, row.line), merge: { list: list.fileName, line: row.line, values: mergeRowValues(row.cells, list.plan) } },
      { batch: lot.data.id },
    );
    if (!r.ok) {
      await app.invoke('batch.abort', { id: lot.data.id }, { batch: lot.data.id });
      return { ok: false, ids, error: r.error.message };
    }
    ids.push((r.data as { document: { item: { id: string } } }).document.item.id);
  }
  await app.invoke('batch.commit', { id: lot.data.id }, { batch: lot.data.id });
  return { ok: true, ids };
}

describe('lecture de la liste', () => {
  it('colonnes reliées par le nom, colonne ignorée, emplacements restants dits', async () => {
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([person(1), person(2)]) });
    expect(list.fileName).toBe('destinataires.xlsx');
    expect(list.sheets).toEqual(['Destinataires']);
    expect(list.headers).toEqual(HEADERS);
    expect(list.rows.map((r) => r.line)).toEqual([2, 3]);
    expect(list.plan.matches.map((m) => [m.column, m.slot])).toEqual([
      ['Nom', 'Nom'],
      ['Adresse', 'Adresse'],
      ['Code postal', 'Code_postal'],
      ['Ville', 'Ville'],
    ]);
    expect(list.plan.ignoredColumns).toEqual(['Téléphone']);
    expect(list.plan.slotsLeft).toEqual(
      expect.arrayContaining([
        { slot: 'projet', bound: 'Projet — Nom' },
        { slot: 'objet', bound: null },
        { slot: 'reference', bound: 'Note — Référence' },
      ]),
    );
    expect(list.template).toEqual({ name: 'Courrier', version: 1 });
  });

  it('CSV (point-virgule, Windows-1252) et ODS lus comme le classeur', async () => {
    const csv = join(env.root, 'liste.csv');
    writeFileSync(csv, Buffer.from(`${HEADERS.join(';')}\r\n${person(1).join(';')}\r\n`, 'latin1'));
    const fromCsv = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: csv });
    expect(fromCsv.headers).toEqual(HEADERS);
    expect(fromCsv.rows[0]!.cells[3]).toBe('Exempleville');
    expect(fromCsv.sheets).toEqual([]);

    const cell = (t: string) => `<table:table-cell office:value-type="string"><text:p>${t}</text:p></table:table-cell>`;
    const row = (cells: string[]) => `<table:table-row>${cells.map(cell).join('')}</table:table-row>`;
    const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3"><office:body><office:spreadsheet><table:table table:name="Vide"/><table:table table:name="Liste">${row(HEADERS)}${row(person(1))}${row(person(2))}</table:table></office:spreadsheet></office:body></office:document-content>`;
    const ods = writeZip(join(env.root, 'liste.ods'), [
      { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.spreadsheet') },
      { name: 'content.xml', data: Buffer.from(content) },
    ]);
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: ods })).rejects.toMatchObject({ code: 'VALIDATION' });
    const fromOds = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: ods, sheet: 'Liste' });
    expect(fromOds.sheets).toEqual(['Vide', 'Liste']);
    expect(fromOds.rows).toHaveLength(2);
    expect(fromOds.plan.matches).toHaveLength(4);
  });

  it('D-1490 : chaque case s’écrit comme le tableur l’affiche, dans la fenêtre, le courrier et l’aperçu du classeur', async () => {
    const path = join(env.root, 'invites.xlsx');
    writeXlsx(path, [
      {
        name: 'Invités',
        rows: [
          ['Nom', 'Adresse', 'Code postal', 'Ville', 'objet'],
          ['Zoé Martin', { value: 46421, code: 14 }, { value: 1000, code: '00000' }, { value: 0.3958333333333333, code: 20 }, { value: 1234.5, code: '#,##0.00\\ "€"' }],
        ],
      },
    ]);
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: path });
    const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
    const shown = ['Zoé Martin', '03/02/2027', '01000', '09:30', '1 234,50 €'];
    expect(list.rows[0]!.cells.map(plain)).toEqual(shown);
    const made = await generateAll(list);
    expect(made.ok).toBe(true);
    const preview = await app.call('documents.previewFile', { documentId: made.ids[0]! });
    expect(preview.paragraphs.map(plain).join('\n')).toContain('01000 09:30');
    const imported = await app.call('documents.importFile', { projectId, typeKey: 'note', title: 'Liste', sourcePath: path });
    const text = await app.call('documents.previewFile', { documentId: imported.item.id });
    expect(plain(text.paragraphs.at(-1)!)).toBe(shown.join(' '));
  });

  it('refus : format non lu, liste trop longue, liste sans ligne, feuille inconnue', async () => {
    const xls = join(env.root, 'ancien.xls');
    writeFileSync(xls, 'x');
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: xls })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    const long = xlsxList(Array.from({ length: 501 }, (_, i) => person(i)), 'longue.xlsx');
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: long })).rejects.toThrow(/plus de 500 lignes/);
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([], 'vide.xlsx') })).rejects.toThrow(/aucune ligne/);
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([person(1)]), sheet: 'Autre' })).rejects.toThrow(/n’existe pas/);
  });
});

describe('génération en lot', () => {
  it('critère US-052 : 20 documents d’un modèle sur une liste en une action', async () => {
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList(Array.from({ length: 20 }, (_, i) => person(i + 1))) });
    const r = await generateAll(list);
    expect(r.ok).toBe(true);
    expect(r.ids).toHaveLength(20);
    const docs = await app.call('documents.list', { projectId });
    expect(docs).toHaveLength(20);
    const d7 = await app.call('documents.get', { documentId: r.ids[6]! });
    expect(d7.item.title).toBe('Courrier — Destinataire 7');
    const xml = readPart(d7.versions[0]!.absolutePath);
    for (const v of ['Destinataire 7', '7 rue des Lilas', '01107', 'Exempleville', 'Refonte']) expect(xml).toContain(v);
    expect(xml).not.toContain('04 65 71 00 07');
    // Compte rendu : d'où viennent les valeurs, sans leur texte ; l'emplacement sans colonne ni donnée est signalé absent.
    const report = d7.versions[0]!.report!;
    expect(report.notices).toContain('Valeurs reprises de la ligne 8 de la liste « destinataires.xlsx » : 4 champs remplis (Adresse, Code_postal, Nom, Ville).');
    expect(report.missing.map((m) => m.slot)).toEqual(['objet']);
    expect(JSON.stringify(report)).not.toContain('rue des Lilas');
    // Aucune divergence inventée juste après la génération.
    expect((await app.call('documents.divergences', { documentId: r.ids[6]! })).divergences).toEqual([]);
  });

  it('une ligne refusée : aucun document enregistré (tout ou rien)', async () => {
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([person(1), person(2), person(3)]) });
    // Deux lignes générées, puis une ligne qui nomme un emplacement que le modèle n'a pas → refus du serveur, lot annulé.
    const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    for (const row of list.rows.slice(0, 2)) {
      const ok = await app.invoke('documents.generateMerged', { projectId, templateId, title: `C ${row.line}`, merge: { list: 'l.xlsx', line: row.line, values: mergeRowValues(row.cells, list.plan) } }, { batch: lot.data.id });
      expect(ok.ok).toBe(true);
    }
    const refused = await app.invoke('documents.generateMerged', { projectId, templateId, title: 'C 4', merge: { list: 'l.xlsx', line: 4, values: { Inconnu: 'x' } } }, { batch: lot.data.id });
    expect(refused).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect(refused.ok ? '' : refused.error.message).toMatch(/pas d’emplacement simple nommé « Inconnu »/);
    await app.invoke('batch.abort', { id: lot.data.id }, { batch: lot.data.id });
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    // Les fichiers des deux documents annulés sont retirés du disque (aucune donnée de la liste ne reste).
    const dir = join(env.workspacesDir, 'ws', 'files', 'documents');
    expect(existsSync(dir) ? readdirSync(dir).filter((n) => n !== 'modeles') : []).toEqual([]);
  });

  it('cellule vide : valeur signalée absente, jamais inventée ; régénération qui garde les valeurs de la ligne', async () => {
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([['Durand', null, '01234', 'Exempleville', null]]) });
    const r = await generateAll(list);
    const first = await app.call('documents.get', { documentId: r.ids[0]! });
    const missing = first.versions[0]!.report!.missing;
    expect(missing).toEqual(expect.arrayContaining([expect.objectContaining({ slot: 'Adresse', reason: 'Cellule vide dans la liste' })]));
    expect(readPart(first.versions[0]!.absolutePath)).toContain('À compléter : ');
    // Régénération : la ligne de la liste est réappliquée, la donnée du projet est relue.
    const pr = await app.call('projects.get', { id: projectId });
    await app.call('projects.update', { id: projectId, rev: pr.project.rev, name: 'Refonte 2' });
    const g = await app.call('documents.generate', { projectId, templateId, documentId: r.ids[0]! });
    expect(g.version.version).toBe(2);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Durand');
    expect(xml).toContain('Refonte 2');
    expect(g.report.notices?.some((n) => n.startsWith('Valeurs reprises de la ligne 2 de la liste'))).toBe(true);
    expect(JSON.stringify(g.report)).not.toContain('mergedRow');
  });

  it('colonne du même nom qu’un emplacement relié : la valeur de la liste passe avant la donnée du projet', async () => {
    const path = join(env.root, 'projet.csv');
    writeFileSync(path, 'Nom;projet\nMartin;Projet de la liste\n');
    const list = await app.call('documents.readMergeList', { projectId, templateId, sourcePath: path });
    expect(list.plan.matches.find((m) => m.slot === 'projet')).toMatchObject({ column: 'projet', replaces: 'Projet — Nom' });
    const r = await generateAll(list);
    const d = await app.call('documents.get', { documentId: r.ids[0]! });
    expect(readPart(d.versions[0]!.absolutePath)).toContain('Projet de la liste');
    expect((await app.call('documents.divergences', { documentId: r.ids[0]! })).divergences).toEqual([]);
  });

  it('cellule vide d’une colonne qui remplace une donnée du projet : la donnée est gardée', async () => {
    const path = join(env.root, 'vide.csv');
    writeFileSync(path, 'Nom;projet\nMartin;\n');
    const r = await generateAll(await app.call('documents.readMergeList', { projectId, templateId, sourcePath: path }));
    const d = await app.call('documents.get', { documentId: r.ids[0]! });
    expect(readPart(d.versions[0]!.absolutePath)).toContain('Refonte');
    expect(d.versions[0]!.report!.missing.map((m) => m.slot)).not.toContain('projet');
  });

  it('refus avant tout lot : projet clos, valeur trop longue, binaire renommé en CSV', async () => {
    const long = join(env.root, 'long.csv');
    writeFileSync(long, `Nom\n${'x'.repeat(10_001)}\n`);
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: long })).rejects.toThrow(/Ligne 2, colonne « Nom » : plus de 10000 signes/);
    const bin = join(env.root, 'binaire.csv');
    writeFileSync(bin, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x0d, 0x00, 0x00, 0x01, 0x02, 0x00, 0x00, 0x00, 0x00, 0x4e, 0x6f, 0x6d]));
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: bin })).rejects.toThrow(/texte ordinaire/);
    const pr = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: pr.project.rev, kind: 'approved', comment: 'Fin' });
    await expect(app.call('documents.readMergeList', { projectId, templateId, sourcePath: xlsxList([person(1)]) })).rejects.toBeTruthy();
  });

  it('contrat : un chemin à la place du nom de la liste est refusé', async () => {
    await expect(app.call('documents.generateMerged', { projectId, templateId, title: 'X', merge: { list: 'C:\\liste.xlsx', line: 2, values: { Nom: 'x' } } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
