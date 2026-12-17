/**
 * DATA-N11 (audit du 2026-12-16, lot E) — les listes d'un projet se lisent par index : `links.list` (index `links_project`,
 * migration `core.0021_links_project`) et `history.list` d'un projet ou d'un élément (`events_project`, `events_entity`).
 * Le plan de chaque requête réellement émise est relu par `EXPLAIN QUERY PLAN` : aucun balayage complet de `links` ni
 * d'`events`. Les filtres facultatifs (élément, genre de lien, genres d'événement, curseur) gardent leur sens.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let p1: string;
let a: string;
let b: string;
let c: string;

interface Captured {
  sql: string;
  params: unknown[];
}

/** Requêtes `SELECT … FROM <table>` émises pendant `fn`, avec leurs valeurs. */
async function capture(table: string, fn: () => Promise<unknown>): Promise<Captured[]> {
  const db = app.requireSession().db;
  const original = db.all.bind(db);
  const seen: Captured[] = [];
  db.all = ((sql: string, ...params: unknown[]) => {
    if (new RegExp(`^\\s*SELECT \\* FROM ${table}\\b`).test(sql)) seen.push({ sql, params });
    return original(sql, ...params);
  }) as typeof db.all;
  try {
    await fn();
  } finally {
    db.all = original;
  }
  return seen;
}

/** Plan lisible de la requête : une ligne par étape (« SEARCH links USING INDEX links_project (project_id=?) »…). */
function plan(q: Captured): string[] {
  return app
    .requireSession()
    .db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${q.sql}`, ...q.params)
    .map((r) => r.detail);
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  p1 = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' })).id;
  const p2 = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
  a = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'A' })).id;
  b = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'B' })).id;
  c = (await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'C' })).id;
  await app.call('links.create', { projectId: p1, fromId: a, toId: b, kind: 'depends_on' });
  await app.call('links.create', { projectId: p2, fromId: c, toId: a, kind: 'depends_on' });
});
afterEach(() => env.cleanup());

describe('DATA-N11 : lectures par index', () => {
  it('links.list : liens du projet, d’un élément, d’un genre, entrants — jamais de balayage complet de links', async () => {
    const calls = await capture('links', async () => {
      expect((await app.call('links.list', { projectId: p1 })).map((l) => l.fromId)).toEqual([a]);
      expect((await app.call('links.list', { projectId: p1, itemId: b })).map((l) => l.toId)).toEqual([b]);
      expect(await app.call('links.list', { projectId: p1, kind: 'relates_to' })).toEqual([]);
      expect((await app.call('links.list', { projectId: p1, includeIncoming: true })).map((l) => l.fromId).sort()).toEqual([a, c].sort());
    });
    expect(calls).toHaveLength(4);
    for (const q of calls) {
      const steps = plan(q);
      expect(steps.join(' | '), q.sql).not.toMatch(/\bSCAN links\b/);
      expect(steps.join(' | ')).toMatch(/links_project/);
    }
  });

  it('history.list : historique d’un projet, d’un élément, par genres et après un curseur — jamais de balayage complet d’events', async () => {
    const calls = await capture('events', async () => {
      const all = await app.call('history.list', { projectId: p1 });
      expect(all.length).toBeGreaterThan(0);
      expect(all.every((e) => e.projectId === p1)).toBe(true);
      const ofA = await app.call('history.list', { entityId: a });
      expect(ofA.length).toBeGreaterThan(0);
      expect(ofA.every((e) => e.entityId === a)).toBe(true);
      const items = await app.call('history.list', { projectId: p1, kinds: ['item'] });
      expect(items.every((e) => e.entityKind === 'item')).toBe(true);
      const older = await app.call('history.list', { projectId: p1, beforeSeq: all[0]!.seq });
      expect(older.every((e) => e.seq < all[0]!.seq)).toBe(true);
    });
    expect(calls).toHaveLength(4);
    for (const q of calls) expect(plan(q).join(' | '), q.sql).not.toMatch(/\bSCAN events\b/);
  });
});
