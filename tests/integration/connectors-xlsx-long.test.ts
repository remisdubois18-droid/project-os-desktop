/**
 * Chantier M, MC20-M-1 et M-2 (EC-58) : classeur d'échange à lignes seulement mises en forme, par l'API réelle.
 * Feuille petite (100 lignes remplies, mises en forme jusqu'à la ligne 20 000) : lue en entier et synchronisée,
 * fin de feuille gardée. Feuille au-delà de la borne (plus de 100 000 lignes écrites) : lue, réécriture refusée et
 * présentée dans le plan ; application par politique refusée avec sa raison, inscrite à l'historique.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { minimalWorkbook } from '../../src/core/connectors';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { testEnv, type TestEnv } from '../helpers/backend';

const CONFIG: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', sheet: 'Feuille', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dir: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  dir = join(env.root, 'echange');
  mkdirSync(dir, { recursive: true });
});
afterEach(() => env.cleanup());

const text = (ref: string, v: string) => `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`;

/** Classeur : en-tête, `filled` lignes remplies (sans référence), puis lignes seulement mises en forme jusqu'à `last`. */
function workbook(filled: number, last: number, col = 'A'): Buffer {
  const rows = [`<row r="1">${text('A1', 'Référence')}${text('B1', 'Titre')}</row>`];
  for (let i = 2; i <= filled + 1; i++) rows.push(`<row r="${i}">${text(`B${i}`, `Action ${i - 1}`)}</row>`);
  for (let i = filled + 2; i <= last; i++) rows.push(`<row r="${i}"><c r="${col}${i}" s="0"/></row>`);
  const parts = minimalWorkbook('Feuille');
  parts['xl/worksheets/sheet1.xml'] = parts['xl/worksheets/sheet1.xml']!.replace('<sheetData/>', `<sheetData>${rows.join('')}</sheetData>`);
  const z = new ZipWriter(null);
  for (const [name, xml] of Object.entries(parts)) z.add(name, Buffer.from(xml, 'utf8'));
  z.finish();
  return z.bytes();
}

const sheetXml = (path: string) => {
  const zip = ZipReader.fromBytes(new Uint8Array(readFileSync(path)));
  return zip.read(zip.entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!).toString('utf8');
};

describe('classeur d’échange à lignes seulement mises en forme (MC20-M-1, M-2)', () => {
  it('feuille petite à cellule lointaine (colonne Z) : refus de réécriture citant la borne de cellules ; politique refusée, inscrite une fois (MC23-M-3)', async () => {
    const path = join(dir, 'loin.xlsx');
    writeFileSync(path, workbook(3, 80_000, 'Z'));
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Loin', filePath: path, spreadsheet: CONFIG });
    const why = /^La feuille « Feuille » est trop grande pour être réécrite : sa lecture entière dépasserait 2\u202f000\u202f000 cellules \(atteinte à la cellule Z\d+\)/;
    expect((await app.call('connectors.analyse', { id: c.id })).problems).toEqual([expect.stringMatching(why)]);
    const conn = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.setPolicy', { id: c.id, rev: conn.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    expect((await app.call('connectors.run', { id: c.id })).reasons).toEqual([expect.stringMatching(why)]);
    await app.call('connectors.run', { id: c.id });
    const syncs = await app.call('connectors.syncs', { connectionId: c.id });
    expect(syncs).toHaveLength(1);
    expect(syncs[0]).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/^Synchronisation refusée : La feuille « Feuille » est trop grande pour être réécrite : sa lecture entière dépasserait 2\u202f000\u202f000 cellules/) });
  });

  it('feuille petite (100 lignes, mise en forme jusqu’à 20 000) : lue en entier et synchronisée, fin de feuille gardée', async () => {
    const path = join(dir, 'suivi.xlsx');
    const bytes = workbook(100, 20_000);
    expect(bytes.length).toBeLessThan(300_000);
    writeFileSync(path, bytes);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: path, spreadsheet: CONFIG });
    const analysis = await app.call('connectors.analyse', { id: c.id });
    expect(analysis.problems).toEqual([]);
    expect(analysis.file.dataRows).toBe(100);
    const sync = await app.call('connectors.apply', { id: c.id, fingerprint: analysis.fingerprint });
    expect(sync.outcome).toBe('applied');
    expect((await app.call('items.list', { projectId, typeKeys: ['action'] })).length).toBe(100);
    // Références écrites dans le fichier ; lignes mises en forme jusqu'à 20 000 toujours là.
    const xml = sheetXml(path);
    expect((xml.match(/<row[\s>]/g) ?? []).length).toBe(20_000);
    expect(xml).toContain('<row r="20000"><c r="A20000" s="0"/></row>');
    const again = await app.call('connectors.analyse', { id: c.id });
    expect(again.problems).toEqual([]);
    expect(again.nothingToDo).toBe(true);
  });

  it('feuille au-delà de la borne (120 000 lignes écrites) : réécriture refusée dans le plan ; politique refusée, inscrite à l’historique', async () => {
    const path = join(dir, 'long.xlsx');
    writeFileSync(path, workbook(3, 120_000));
    const before = readFileSync(path);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Long', filePath: path, spreadsheet: CONFIG });
    const analysis = await app.call('connectors.analyse', { id: c.id });
    const why = /^La feuille « Feuille » est trop grande pour être réécrite \(plus de 10 002 lignes écrites, vides ou seulement mises en forme, et plus de 100 000 lignes ou 8 Mio une fois décompressée\) : elle est lue, mais Project OS ne la réécrit pas/;
    expect(analysis.problems).toEqual([expect.stringMatching(why)]);
    expect(analysis.rows.length).toBe(3);
    await expect(app.call('connectors.apply', { id: c.id, fingerprint: analysis.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    const conn = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.setPolicy', { id: c.id, rev: conn.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    const run = await app.call('connectors.run', { id: c.id });
    expect(run.applied).toBe(false);
    expect(run.reasons).toEqual([expect.stringMatching(why)]);
    const syncs = await app.call('connectors.syncs', { connectionId: c.id });
    expect(syncs).toHaveLength(1);
    // Nouvel appel sur le même fichier : raison rendue, pas de seconde inscription (MC21-M-4).
    expect((await app.call('connectors.run', { id: c.id })).reasons).toEqual([expect.stringMatching(why)]);
    expect(await app.call('connectors.syncs', { connectionId: c.id })).toHaveLength(1);
    expect(syncs[0]).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/^Synchronisation refusée : La feuille « Feuille » est trop grande/) });
    const history = await app.call('history.list', { projectId, limit: 20 });
    expect(history.some((h) => /Synchronisation « Long » échouée, rien n’a été modifié : Synchronisation refusée/.test(JSON.stringify(h)))).toBe(true);
    expect(readFileSync(path).equals(before)).toBe(true);
    expect((await app.call('items.list', { projectId, typeKeys: ['action'] })).length).toBe(0);
    // Fichier changé : le refus suivant est inscrit.
    writeFileSync(path, workbook(4, 120_000));
    await app.call('connectors.run', { id: c.id });
    expect(await app.call('connectors.syncs', { connectionId: c.id })).toHaveLength(2);
  });
});
