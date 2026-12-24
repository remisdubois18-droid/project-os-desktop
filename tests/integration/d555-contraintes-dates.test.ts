/**
 * Contrainte de date et date limite (D-555 ; UC-16, UC-21) — `items.setScheduling`, API réelle : écriture, élément rendu, événement de l'historique,
 * refus (rien d'écrit), tâche parente, élément supprimé, mêmes valeurs sans trace, `rev` inchangé, extensions refusées, migration.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { REFUSED_WRITE_CAPABILITIES } from '../../src/core/extensions/permissions';
import type { TaskConstraint } from '../../src/core/domain/task-constraint';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const action = (title: string, parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title, ...(parentId ? { parentId } : {}) });
const set = (id: string, constraint: TaskConstraint | null, deadline: string | null = null) => app.call('items.setScheduling', { id, constraint, deadline });
const row = (id: string) => app.requireSession().db.get('SELECT constraint_type, constraint_date, deadline, rev FROM items WHERE id = ?', id);
const eventCount = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item'")!.n;

describe('items.setScheduling', () => {
  it('écrit, rend, inscrit seulement ce qui change ; rev inchangé ; mêmes valeurs : aucune trace ; retrait', async () => {
    const a = await action('A');
    expect('constraintType' in a || 'constraintDate' in a || 'deadline' in a).toBe(false);
    const n = eventCount();
    expect(await set(a.id, { type: 'snet', date: '2027-01-11' }, '2027-02-01')).toMatchObject({ constraintType: 'snet', constraintDate: '2027-01-11', deadline: '2027-02-01', rev: a.rev });
    await set(a.id, { type: 'snet', date: '2027-01-11' }, '2027-02-01');
    expect(eventCount()).toBe(n + 1);
    await set(a.id, { type: 'alap', date: null }, '2027-02-01');
    const last = (await app.call('history.list', { entityId: a.id })).find((e) => e.changes.some((c) => c.after === 'alap'))!;
    expect(last.changes).toEqual([
      { field: 'constraintType', before: 'snet', after: 'alap' },
      { field: 'constraintDate', before: '2027-01-11', after: null },
    ]);
    const bare = await set(a.id, null);
    expect('constraintType' in bare || 'deadline' in bare).toBe(false);
    expect(row(a.id)).toEqual({ constraint_type: null, constraint_date: null, deadline: null, rev: a.rev });
  });

  it('refus sans rien écrire : date manquante, date de trop, date impossible, parent, élément supprimé', async () => {
    const parent = await action('Parent');
    const a = await action('A', parent.id);
    const before = eventCount();
    await expect(set(a.id, { type: 'mso', date: null })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Cette contrainte demande une date.' });
    await expect(set(a.id, { type: 'alap', date: '2027-01-11' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(a.id, { type: 'mso', date: '2027-02-30' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(a.id, null, '1999-01-01')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(parent.id, { type: 'mso', date: '2027-01-11' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(a.ref) });
    expect(eventCount()).toBe(before);
    // Une date limite reste permise sur un parent.
    expect(await set(parent.id, null, '2027-02-01')).toMatchObject({ deadline: '2027-02-01' });
    const gone = await action('B');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await expect(set(gone.id, null, '2027-02-01')).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('refusée aux extensions', () => expect(REFUSED_WRITE_CAPABILITIES).toContain('items.setScheduling'));
});
