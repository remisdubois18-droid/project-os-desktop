/**
 * Chantier M — preuves des formats déclarés par le module Connecteurs (`src/core/connectors/formats.ts`, NOUVEAU-C-M-3).
 * Chaque test porte dans son titre la marque de la case prouvée (`formats:<format>:<opération>`), exigée par la matrice
 * des formats du chantier L. Import = fichier → projet ; export = projet → fichier ; en local et sur WebDAV simulé.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import { CONNECTORS_FORMATS } from '../../src/core/connectors/formats';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { declarationProblems, requiredProofs } from '../../src/core/formats/matrix';
import { dateStyles, readSheet as readXlsxSheet, sharedStrings, workbookSheets } from '../../src/core/imports';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const ROOT = join(__dirname, '..', '..');
const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'project' },
    { target: 'field:echeance', column: 'Échéance', master: 'file' },
  ],
};

let dav: SimulatedWebdav;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dir: string;

beforeAll(async () => {
  dav = await startSimulatedWebdav();
});
afterAll(() => dav.close());
beforeEach(async () => {
  dav.files.clear();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  dir = join(env.root, 'echange');
  mkdirSync(dir, { recursive: true });
});
afterEach(() => env.cleanup());

const sync = async (id: string) => app.call('connectors.apply', { id, fingerprint: (await app.call('connectors.analyse', { id })).fingerprint });
const local = (name: string, extra: Partial<SpreadsheetConfig> = {}) =>
  app.call('connectors.create', { projectId, kind: 'spreadsheet', label: name, filePath: join(dir, name), spreadsheet: { ...CONFIG, ...extra } });
const remote = (name: string, extra: Partial<SpreadsheetConfig> = {}) =>
  app.call('connectors.create', { projectId, kind: 'spreadsheet', label: name, remote: { kind: 'webdav', url: `${dav.url}/dav/equipe/${name}`, auth: 'none' }, spreadsheet: { ...CONFIG, ...extra } });

function workbookRows(bytes: Uint8Array, sheetName: string): string[][] {
  const zip = ZipReader.fromBytes(bytes);
  const parts = new Map(zip.entries.map((e) => [e.name, zip.read(e).toString('utf8')] as const));
  const { sheets, date1904 } = workbookSheets(parts.get('xl/workbook.xml')!, parts.get('xl/_rels/workbook.xml.rels')!);
  const s = sheets.find((x) => x.name === sheetName)!;
  const strings = parts.get('xl/sharedStrings.xml');
  const styles = parts.get('xl/styles.xml');
  return readXlsxSheet(parts.get(s.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904).records.map((r) => r.cells);
}

describe('déclarations des formats des connecteurs', () => {
  it('cohérentes avec l’inventaire du chantier L ; chaque case couverte a sa preuve dans le fichier cité', () => {
    expect(declarationProblems(FORMAT_INVENTORY, CONNECTORS_FORMATS)).toEqual([]);
    const missing = requiredProofs(CONNECTORS_FORMATS).filter((p) => !existsSync(join(ROOT, p.file)) || !readFileSync(join(ROOT, p.file), 'utf8').includes(p.tag));
    expect(missing).toEqual([]);
    expect(CONNECTORS_FORMATS.find((d) => d.format === 'ics')!.operations.import).toMatchObject({ state: 'covered', fidelity: 2, proofs: ['tests/integration/connectors-calendar-import.test.ts'] });
  });
});

describe('preuves', () => {
  it('formats:csv:export — le projet écrit le tableur d’échange (local et WebDAV)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser', fields: { echeance: '2026-10-01' } });
    await sync((await local('suivi.csv')).id);
    expect(readFileSync(join(dir, 'suivi.csv'), 'utf8')).toContain(`${a.ref};Recenser;01/10/2026`);
    await sync((await remote('suivi.csv')).id);
    expect(dav.text('/dav/equipe/suivi.csv')).toContain(`${a.ref};Recenser;01/10/2026`);
  });

  it('formats:csv:import — les valeurs du tableur sont reportées dans le projet (local et WebDAV)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser' });
    const c = await local('suivi.csv');
    await sync(c.id);
    writeFileSync(join(dir, 'suivi.csv'), CSV_BOM + csvLines([['Référence', 'Titre', 'Échéance'], [a.ref, 'Recenser', '15/10/2026'], ['', 'Former les agents', '02/11/2026']]));
    await sync(c.id);
    const r = await remote('distant.csv');
    await sync(r.id);
    dav.put('/dav/equipe/distant.csv', CSV_BOM + csvLines([['Référence', 'Titre', 'Échéance'], [a.ref, 'Recenser', '20/10/2026']]));
    await sync(r.id);
    const items = await app.call('items.list', { projectId });
    expect(items.find((i) => i.id === a.id)!.fields.echeance).toBe('2026-10-20');
    expect(items.some((i) => i.title === 'Former les agents' && i.fields.echeance === '2026-11-02')).toBe(true);
  });

  it('formats:xlsx:export — le classeur est écrit, seule la feuille synchronisée (local et WebDAV)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser', fields: { echeance: '2026-10-01' } });
    await sync((await local('suivi.xlsx', { sheet: 'Suivi' })).id);
    expect(workbookRows(new Uint8Array(readFileSync(join(dir, 'suivi.xlsx'))), 'Suivi')[1]).toEqual([a.ref, 'Recenser', '01/10/2026']);
    await sync((await remote('suivi.xlsx', { sheet: 'Suivi' })).id);
    expect(workbookRows(dav.files.get('/dav/equipe/suivi.xlsx')!, 'Suivi')[1]).toEqual([a.ref, 'Recenser', '01/10/2026']);
  });

  it('formats:xlsx:import — les valeurs du classeur sont reportées dans le projet (WebDAV)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser', fields: { echeance: '2026-10-01' } });
    const r = await remote('suivi.xlsx', { sheet: 'Suivi' });
    await sync(r.id);
    // Le classeur écrit par Project OS est relu : la valeur modifiée « dans le tableur » est reportée.
    const zip = ZipReader.fromBytes(dav.files.get('/dav/equipe/suivi.xlsx')!);
    const { ZipWriter } = await import('../../src/backend/util/zip');
    const w = ZipWriter.inMemory();
    for (const e of zip.entries) {
      let data = zip.read(e);
      if (/worksheets\/sheet/.test(e.name)) data = Buffer.from(data.toString('utf8').replace(/<c r="C2"[^>]*>.*?<\/c>/, '<c r="C2" t="inlineStr"><is><t>15/10/2026</t></is></c>'), 'utf8');
      w.add(e.name, data);
    }
    w.finish();
    dav.put('/dav/equipe/suivi.xlsx', new Uint8Array(w.bytes()));
    const analysis = await app.call('connectors.analyse', { id: r.id });
    expect(analysis.problems).toEqual([]);
    await app.call('connectors.apply', { id: r.id, fingerprint: analysis.fingerprint });
    expect((await app.call('items.get', { id: a.id })).fields.echeance).toBe('2026-10-15');
  });

  it('formats:ics:export — l’agenda est écrit (local et WebDAV)', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser', fields: { echeance: '2026-10-01' } });
    const include = { actions: true, milestones: true, meetings: true };
    await sync((await app.call('connectors.create', { projectId, kind: 'calendar', label: 'A', filePath: join(dir, 'a.ics'), calendar: { calendarName: 'P', include } })).id);
    expect(readFileSync(join(dir, 'a.ics'), 'utf8')).toMatch(/BEGIN:VEVENT[\s\S]*Recenser/);
    await sync((await app.call('connectors.create', { projectId, kind: 'calendar', label: 'B', remote: { kind: 'webdav', url: `${dav.url}/dav/equipe/b.ics`, auth: 'none' }, calendar: { calendarName: 'P', include } })).id);
    expect(dav.text('/dav/equipe/b.ics')).toMatch(/BEGIN:VEVENT[\s\S]*Recenser/);
  });
});
