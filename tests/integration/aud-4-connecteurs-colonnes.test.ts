/**
 * AUD-4 — connecteur d’échange dont les colonnes sont écrites en lettres non latines (cyrillique ici) : chaque colonne
 * configurée doit retrouver sa propre colonne dans le fichier. Avant correction, la comparaison des noms de colonnes les
 * ramenait toutes à « vide » : la première colonne était prise pour la référence, le titre et le statut à la fois.
 * Via l’API réelle (SQLite temporaire), sans maquette.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { decodeBytes, readTable } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let file: string;

const configOf = (id: string, title: string, state: string): SpreadsheetConfig => ({
  typeKey: 'action',
  idColumn: id,
  fields: [
    { target: 'title', column: title, master: 'project' },
    { target: 'state', column: state, master: 'file' },
  ],
});
// V2-3 : second jeu dont les noms ne diffèrent que par la partie non latine et partagent un mot latin ou un chiffre.
const CONFIGS: [string, string, string][] = [['Номер', 'Название', 'Статус'], ['Réf Номер', 'Réf Название', 'Réf Статус'], ['Колонка 1', 'Другая 1', 'Третья 1']];

const readSheet = (): string[][] => {
  const t = readTable(decodeBytes(new Uint8Array(readFileSync(file))).text, ';');
  return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  file = join(env.root, 'echange', 'suivi.csv');
  mkdirSync(join(env.root, 'echange'), { recursive: true });
});
afterEach(() => env.cleanup());

describe.each(CONFIGS)('colonnes non latines (%s, %s, %s)', (idCol, titleCol, stateCol) => {
  const CONFIG = configOf(idCol, titleCol, stateCol);
  it('l’export écrit chaque colonne à sa place ; une modification du statut dans le fichier est reprise comme statut', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Première', fields: {} });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Seconde', fields: {} });
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi cyrillique', filePath: file, spreadsheet: CONFIG });
    const first = await app.call('connectors.analyse', { id: c.id });
    await app.call('connectors.apply', { id: c.id, fingerprint: first.fingerprint });
    const rows = readSheet();
    expect(rows[0]).toEqual([idCol, titleCol, stateCol]);
    expect(rows.slice(1).map((r) => [r[0], r[1]])).toEqual([[a.ref, 'Première'], ['A-2', 'Seconde']]);

    writeFileSync(file, CSV_BOM + csvLines(rows.map((r, i) => (i === 1 ? [r[0]!, r[1]!, 'En cours'] : r))));
    const second = await app.call('connectors.analyse', { id: c.id });
    expect(second.problems).toEqual([]);
    const changed = second.rows.filter((r) => r.status === 'update');
    expect(changed).toHaveLength(1);
    expect(changed[0]!.changes.map((x) => [x.target, x.direction])).toEqual([['state', 'to_project']]);
    await app.call('connectors.apply', { id: c.id, fingerprint: second.fingerprint });
    const after = await app.call('items.get', { id: a.id });
    expect([after.title, after.state]).toEqual(['Première', 'en_cours']);
  });
});
