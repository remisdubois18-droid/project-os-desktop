/**
 * AUD-4 — import de titres écrits en lettres non latines (cyrillique, chinois, grec, arabe) ou en ponctuation : la
 * comparaison des titres (doublons du fichier, rapprochement avec les objets existants) ne doit jamais les confondre.
 * Avant correction, « Задача вторая », « 任务一 » et « !!! » s’écrivaient tous « vide » pour la comparaison : toute ligne
 * après la première était écartée comme « doublon (même titre) » et, à la réimportation, rapprochée du premier objet.
 * Via l’API réelle (SQLite temporaire), sans maquette.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const TITLES = ['Задача первая', 'Задача вторая', '任务一', '任务二', 'Εργασία πρώτη', 'Εργασία δεύτερη', 'المهمة الأولى', 'المهمة الثانية', '!!!', '???',
  // V2-3 : paires qui ne diffèrent que par la partie non latine et partagent un chiffre ou un mot latin (la classe de lettres Unicode doit être vérifiée)
  'Задача 1', 'Другая 1', 'Tâche Задача', 'Tâche Другая'];

describe('titres non latins', () => {
  it('chaque titre distinct est créé ; aucun n’est écarté comme doublon', async () => {
    const path = join(env.root, 'titres.csv');
    writeFileSync(path, ['Titre', ...TITLES].join('\n') + '\n');
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p.rows.map((r) => [r.cells[0]!.display, r.status])).toEqual(TITLES.map((t) => [t, 'create']));
    expect(p.rows.flatMap((r) => r.warnings)).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: TITLES.length, skipped: 0, error: 0 });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual([...TITLES].sort());
  });

  it('à la réimportation, chaque ligne se rapproche de son propre objet, jamais du premier', async () => {
    const path = join(env.root, 'titres.csv');
    writeFileSync(path, ['Titre', ...TITLES].join('\n') + '\n');
    const first = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: first.fingerprint });
    const items = await app.call('items.list', { projectId });
    const refOf = new Map(items.map((i) => [i.title, i.ref]));
    const again = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(again.rows.map((r) => [r.cells[0]!.display, r.match?.ref ?? null, r.status])).toEqual(TITLES.map((t) => [t, refOf.get(t), 'unchanged']));
  });
});
