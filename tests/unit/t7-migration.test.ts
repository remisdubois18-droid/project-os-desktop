/**
 * T7a, étape 1 : migration `checklists.0002_lists` (UC-42). Sur un espace monté jusqu'à `checklists.0001` avec des cases
 * existantes : une liste « Liste à cocher » par carte, **lignes de liste entières égales sur deux bases migrées à des heures
 * différentes**, ordre et états des cases inchangés ; la copie figée de la dérivation est égale à celle du noyau.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { checklistsMigrations, frozenDefaultListId } from '../../src/backend/modules/checklists/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { defaultListId } from '../../src/core/domain/checklist-lists';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'checklists.0002_lists';
const oldChecklists: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'checklists')!, migrations: checklistsMigrations.filter((m) => m.id !== ID) };
const withOld = BACKEND_MODULES.map((m) => (m.id === 'checklists' ? oldChecklists : m));

describe('T7a : migration checklists.0002_lists', () => {
  it('le module garde sa première migration et ajoute la deuxième', () => {
    expect(checklistsMigrations.map((m) => m.id).slice(0, 2)).toEqual(['checklists.0001_init', ID]);
  });

  it('la copie figée de la dérivation est égale à celle du noyau', () => {
    for (let i = 0; i < 300; i++) {
      const id = `0192${String(i).padStart(4, '0')}-1111-7222-8333-${String(i * 104729).padStart(12, '0')}`;
      expect(frozenDefaultListId(id)).toBe(defaultListId(id));
    }
  });

  async function migratedBase(name: string, hourLabel: string) {
    env = testEnv();
    const before = env.makeApp({ modules: withOld });
    const dir = join(env.workspacesDir, name);
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const p = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a1 = await before.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte 1' });
    const a2 = await before.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte 2' });
    // Le service neuf ne sait plus écrire sans listes : les cases d'avant sont posées en SQL, dans la forme de `0001`.
    const db0 = before.requireSession().db as unknown as SqliteDb;
    const put = (id: string, item: string, pos: number, text: string, done: number, at: string) =>
      db0.run(
        `INSERT INTO checklist_items (id, item_id, project_id, position, text, done, done_at, done_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Alice', ?, 'Alice')`,
        id, item, p.id, pos, text, done, done ? at : null, done ? 'Alice' : null, at, at,
      );
    put('01920000-0000-7000-8000-000000000001', a1.id, 1, 'Un', 1, `2026-01-0${hourLabel === 'matin' ? 1 : 2}T08:00:00.000Z`);
    put('01920000-0000-7000-8000-000000000002', a1.id, 2, 'Deux', 0, '2026-01-03T08:00:00.000Z');
    put('01920000-0000-7000-8000-000000000003', a2.id, 1, 'Trois', 0, '2026-01-04T08:00:00.000Z');
    const cases0 = db0.all<Record<string, unknown>>('SELECT * FROM checklist_items ORDER BY item_id, position, id');
    expect(db0.all(`SELECT name FROM sqlite_master WHERE name = 'checklist_lists'`)).toEqual([]);
    before.dispose();
    void hourLabel;
    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    return { db1, cases0, a1: a1.id, a2: a2.id, after };
  }

  it('une liste « Liste à cocher » par carte, cases rangées dedans, ordre et états inchangés', async () => {
    const m = await migratedBase('ws1', 'matin');
    const lists = m.db1.all<Record<string, unknown>>('SELECT * FROM checklist_lists ORDER BY item_id');
    expect(lists).toHaveLength(2);
    for (const l of lists) {
      expect(l).toMatchObject({ title: 'Liste à cocher', position: 0, created_by: 'Liste à cocher', updated_by: 'Liste à cocher' });
      expect(l.id).toBe(defaultListId(String(l.item_id)));
      expect(l.id).not.toBe(l.item_id);
    }
    const cases1 = m.db1.all<Record<string, unknown>>('SELECT * FROM checklist_items ORDER BY item_id, position, id');
    expect(cases1.map(({ list_id: _l, ...rest }) => rest)).toEqual(m.cases0);
    expect(cases1.every((c) => c.list_id === defaultListId(String(c.item_id)))).toBe(true);
    const list = await m.after.call('checklist.list', { itemId: m.a1 });
    expect(list.lists).toHaveLength(1);
    expect(list.lists[0]).toMatchObject({ title: 'Liste à cocher', done: 1, total: 2 });
    expect(list.entries.map((e) => [e.text, e.done])).toEqual([['Un', true], ['Deux', false]]);
  }, 60_000);

  it('deux bases migrées à des heures différentes ont les mêmes lignes de liste entières (toutes colonnes)', async () => {
    const one = await migratedBase('ws-a', 'a');
    const rowsOne = one.db1.all<Record<string, unknown>>('SELECT * FROM checklist_lists ORDER BY id').map((r) => ({ ...r, item_id: 'X', project_id: 'X', id: 'X', created_at: 'T', updated_at: 'T' }));
    const seconds = await migratedBase('ws-b', 'b');
    const rowsTwo = seconds.db1.all<Record<string, unknown>>('SELECT * FROM checklist_lists ORDER BY id').map((r) => ({ ...r, item_id: 'X', project_id: 'X', id: 'X', created_at: 'T', updated_at: 'T' }));
    expect(rowsTwo).toEqual(rowsOne);
    // Les colonnes d'heure ne sont jamais l'heure du poste : recopiées de la plus ancienne case.
    const raw = seconds.db1.all<{ created_at: string; item_id: string }>('SELECT created_at, item_id FROM checklist_lists');
    for (const r of raw) {
      const oldest = seconds.db1.get<{ at: string }>('SELECT MIN(created_at) AS at FROM checklist_items WHERE item_id = ?', r.item_id)!.at;
      expect(r.created_at).toBe(oldest);
    }
  }, 120_000);
});

describe('T7b : migration checklists.0003_case_details', () => {
  const ID3 = 'checklists.0003_case_details';
  it('le module ajoute la troisième migration, additive : quatre colonnes vides sur les cases existantes, rien d’autre ne bouge', async () => {
    expect(checklistsMigrations.map((m) => m.id).slice(0, 3)).toEqual(['checklists.0001_init', ID, ID3]);
    env = testEnv();
    const upTo2: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'checklists')!, migrations: checklistsMigrations.filter((m) => m.id !== ID3) };
    const before = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'checklists' ? upTo2 : m)) });
    const dir = join(env.workspacesDir, 'ws3');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const p = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const card = await before.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte' });
    await before.call('checklist.add', { itemId: card.id, text: 'Une case' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    const cols0 = db0.all<{ name: string }>(`SELECT name FROM pragma_table_info('checklist_items')`).map((c) => c.name);
    expect(cols0).not.toContain('due_on');
    const rows0 = db0.all<Record<string, unknown>>('SELECT * FROM checklist_items');
    const lists0 = db0.all<Record<string, unknown>>('SELECT * FROM checklist_lists');
    before.dispose();
    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    const rows1 = db1.all<Record<string, unknown>>('SELECT * FROM checklist_items');
    expect(rows1.map(({ assignee, due_on, converted_item_id, details_at, ...rest }) => ({ assignee, due_on, converted_item_id, details_at, rest }))).toEqual(rows0.map((r) => ({ assignee: null, due_on: null, converted_item_id: null, details_at: null, rest: r })));
    expect(db1.all('SELECT * FROM checklist_lists')).toEqual(lists0);
    expect(await after.call('checklist.list', { itemId: card.id })).toMatchObject({ total: 1, entries: [{ assignee: null, dueOn: null, converted: false, convertedItemId: null }] });
  }, 60_000);
});
