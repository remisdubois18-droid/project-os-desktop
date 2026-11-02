/**
 * T7c, étape 15 (UC-16 en partie, UC-42) — la description avec ses marques voyage sans transformation : fichier du projet signé,
 * export de la Liste (CSV et tableur), document produit, autre poste. Les marques ne sont PAS retirées (P6). Postes simulés
 * (deux applications dans un même processus) ; aucun essai ne dépend du jour.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { LONGTEXT_MAX } from '../../src/core/domain/fields';
import { parseCsv } from '../../src/core/imports/csv';
import { readSheet } from '../../src/core/imports/xlsx';
import { MAX_CELL_CHARS } from '../../src/core/spreadsheets/ods';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { METHOD_KEY, poste, signerOf, testEnv, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const TEXT = '## Objet\nUn **point net** et *doux*\n\n- première puce\n- seconde puce\n\n1. un\n2. deux\n\n<b>x</b> <script>alert(1)</script> https://exemple.fr\r\nfin';
let env: TestEnv;
afterEach(() => env?.cleanup());

describe('fichier du projet signé et autre poste', () => {
  it('(a, d) la description traverse le fichier signé et ressort égale à l’octet chez le second poste', async () => {
    env = testEnv();
    const paul = await poste(env, 'Paul');
    const marie = await poste(env, 'Marie');
    await call(paul.app, 'projectfile.createSigner', {});
    const project = await call(paul.app, 'projects.create', { name: 'Texte riche', code: 'RCH', methodKey: METHOD_KEY });
    const card = await call(paul.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Carte décrite', fields: { description: TEXT } });
    const stored = (await call(paul.app, 'items.get', { id: card.id })).fields.description as string;
    expect(stored.replace(/\r\n/g, '\n')).toBe(TEXT.replace(/\r\n/g, '\n'));
    const out = join(env.root, 'recus');
    mkdirSync(out, { recursive: true });
    const file = join(out, 'riche.posprojet');
    await call(paul.app, 'projectfile.build', { projectId: project.id, filePath: file, plain: true });
    await call(marie.app, 'projectfile.recognize', { filePath: file, name: 'Paul' });
    const sha = (await call(marie.app, 'projectfile.inspect', { filePath: file })).bodySha256;
    await call(marie.app, 'projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint: await signerOf(marie.app, file) } });
    const atMarie = await call(marie.app, 'items.get', { id: card.id });
    expect(atMarie.fields.description).toBe(stored);
  }, 120_000);
});

const VIEW = 'actions_detail';
async function exportsApp() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  def.views.push({ key: VIEW, label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'Export riche', code: 'EXP', methodKey: NOTE_METHOD_KEY })).id as string;
  return { app, projectId };
}
const csvRows = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);

describe('export de la Liste (P6 : les marques restent)', () => {
  it('(b) CSV : marques lisibles ; une description qui commence par « - » reçoit l’apostrophe de protection', async () => {
    const { app, projectId } = await exportsApp();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Avec marques', fields: { description: '## Objet\n**gras** et *ital*' } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Commence par une puce', fields: { description: '- première puce\n- seconde' } });
    const target = join(env.root, 'riche.csv');
    await app.call('documents.exportView', { projectId, viewKey: VIEW, format: 'csv', targetPath: target });
    const rows = csvRows(target);
    const byTitle = Object.fromEntries(rows.slice(1).map((r) => [r[1], r[2]]));
    expect(byTitle['Avec marques']).toBe('## Objet\n**gras** et *ital*');
    expect(byTitle['Commence par une puce']).toBe("'- première puce\n- seconde"); // apostrophe de protection formule, dite au guide
  });

  it('(b) tableur : marques lisibles ; une description de plus de 32 767 signes est coupée par cellule (la fiche en admet 100 000)', async () => {
    const { app, projectId } = await exportsApp();
    const long = `**début**${'a'.repeat(MAX_CELL_CHARS + 500)}fin`;
    expect(long.length).toBeLessThanOrEqual(LONGTEXT_MAX);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Très longue', fields: { description: long } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Courte', fields: { description: '## Titre\n- puce' } });
    const target = join(env.root, 'riche.xlsx');
    await app.call('documents.exportView', { projectId, viewKey: VIEW, format: 'xlsx', targetPath: target });
    const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
    const byTitle = Object.fromEntries(rows.slice(1).map((r) => [r[1], r[2] ?? '']));
    expect(byTitle['Courte']).toBe('## Titre\n- puce');
    const cut = byTitle['Très longue']!;
    expect(cut.startsWith('**début**')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(MAX_CELL_CHARS);
    expect(cut.length).toBeLessThan(long.length);
  });
});

describe('document produit', () => {
  it('(c) un champ texte long de la fiche entre dans le document avec ses marques', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = noteMethod();
    const note = def.objectTypes.find((t) => t.key === 'note')!;
    note.fields = [...note.fields, { key: 'notes', label: 'Notes', type: 'longtext' }];
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'Doc riche', code: 'DOC', methodKey: NOTE_METHOD_KEY })).id as string;
    const src = writeDocx(join(env.root, 'Note.docx'), [p('Notes : {{notes}}'), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join(''), 'En-tête');
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const bindings = [{ slot: 'notes', kind: 'scalar', source: 'doc.fields.notes', label: 'Note — Notes' }] as Binding[];
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    const templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id as string;
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note riche', fields: { notes: '**net** et *doux* <b>x</b>' } });
    expect(g.document.item.fields.notes).toBe('**net** et *doux* <b>x</b>');
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('**net** et *doux*');
    expect(xml).toContain('&lt;b&gt;x&lt;/b&gt;'); // une balise écrite reste du texte échappé
  }, 60_000);
});
