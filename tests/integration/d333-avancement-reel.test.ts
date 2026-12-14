/**
 * Avancement réel (D-333 ; UC-16, UC-19) — `items.setProgress`, API réelle : écriture des trois valeurs, élément rendu, événement de l'historique,
 * refus en VALIDATION (phrase en français, rien d'écrit), tâche parente refusée, élément supprimé, mêmes valeurs sans trace, `rev` inchangé,
 * extensions refusées, migration `core.0020_item_actuals` (colonnes nulles pour un élément d'avant).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { REFUSED_WRITE_CAPABILITIES } from '../../src/core/extensions/permissions';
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
const setProgress = (id: string, percentComplete: number, actualStart: string | null, actualEnd: string | null) =>
  app.call('items.setProgress', { id, percentComplete, actualStart, actualEnd });
const row = (id: string) =>
  app.requireSession().db.get<{ percent_complete: number | null; actual_start: string | null; actual_end: string | null; rev: number }>(
    'SELECT percent_complete, actual_start, actual_end, rev FROM items WHERE id = ?',
    id,
  )!;
const eventCount = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item'")!.n;

async function refused(p: Promise<unknown>, id: string, message: RegExp, path?: string) {
  const before = JSON.stringify(row(id));
  const n = eventCount();
  const e = (await p.catch((x) => x)) as { code: string; message: string; details?: { path: string; message: string }[] };
  expect(e, 'appel accepté à tort').toMatchObject({ code: 'VALIDATION' });
  // Refus de la forme des paramètres : phrase générale, la phrase précise est dans le détail du champ.
  expect([e.message, ...(e.details ?? []).map((d) => d.message)].join(' | ')).toMatch(message);
  if (path) expect(e.details?.[0]?.path).toBe(path);
  expect(JSON.stringify(row(id))).toBe(before);
  expect(eventCount()).toBe(n);
}

describe('items.setProgress', () => {
  it('élément d’avant : rien de saisi (colonnes nulles, aucune clé rendue)', async () => {
    const a = await action('A');
    expect(row(a.id)).toMatchObject({ percent_complete: null, actual_start: null, actual_end: null });
    const got = await app.call('items.get', { id: a.id });
    expect('percentComplete' in got || 'actualStart' in got || 'actualEnd' in got).toBe(false);
  });

  it('écrit les trois valeurs, les rend, inscrit un événement « modifié » avec les changements ; rev inchangé', async () => {
    const a = await action('A');
    const n = eventCount();
    const out = await setProgress(a.id, 40, '2020-01-06', null);
    expect(out).toMatchObject({ percentComplete: 40, actualStart: '2020-01-06', rev: a.rev });
    expect('actualEnd' in out).toBe(false);
    expect(row(a.id)).toEqual({ percent_complete: 40, actual_start: '2020-01-06', actual_end: null, rev: a.rev });
    expect(eventCount()).toBe(n + 1);
    const done = await setProgress(a.id, 100, '2020-01-06', '2020-01-10');
    expect(done).toMatchObject({ percentComplete: 100, actualStart: '2020-01-06', actualEnd: '2020-01-10' });
    const history = await app.call('history.list', { entityId: a.id });
    const last = history.find((e) => e.changes.some((c) => c.field === 'actualEnd'))!;
    expect(last.action).toBe('updated');
    expect(last.changes).toEqual([
      { field: 'percentComplete', before: 40, after: 100 },
      { field: 'actualEnd', before: null, after: '2020-01-10' },
    ]);
  });

  it('mêmes valeurs : rien d’écrit, rien d’inscrit ; tout remis à zéro : colonnes nulles', async () => {
    const a = await action('A');
    await setProgress(a.id, 0, null, null);
    expect(eventCount()).toBe(1);
    await setProgress(a.id, 100, '2020-01-06', '2020-01-06');
    const n = eventCount();
    await setProgress(a.id, 100, '2020-01-06', '2020-01-06');
    expect(eventCount()).toBe(n);
    const cleared = await setProgress(a.id, 0, null, null);
    expect(row(a.id)).toMatchObject({ percent_complete: null, actual_start: null, actual_end: null });
    expect('percentComplete' in cleared).toBe(false);
  });

  it('refus des règles du noyau, au champ visé, rien d’écrit', async () => {
    const a = await action('A');
    await refused(setProgress(a.id, 30, null, null), a.id, /début réel/, 'actualStart');
    await refused(setProgress(a.id, 100, '2020-01-06', null), a.id, /fin réelle/, 'actualEnd');
    await refused(setProgress(a.id, 50, '2020-01-06', '2020-01-08'), a.id, /100 %/, 'percentComplete');
    await refused(setProgress(a.id, 100, null, '2020-01-08'), a.id, /début réel/, 'actualStart');
    await refused(setProgress(a.id, 100, '2020-01-08', '2020-01-06'), a.id, /précéder/, 'actualEnd');
    await refused(setProgress(a.id, 10, '2999-01-04', null), a.id, /après aujourd’hui/, 'actualStart');
    await refused(setProgress(a.id, 101, null, null), a.id, /va de 0 à 100/);
    await refused(setProgress(a.id, 10, '2020-02-30', null), a.id, /n’existe pas/);
  });

  it('tâche parente : refusée (son avancement se calcule depuis ses sous-éléments), la référence d’un sous-élément est citée', async () => {
    const p = await action('Lot');
    const c = await action('Tâche', p.id);
    await refused(setProgress(p.id, 50, '2020-01-06', null), p.id, new RegExp(`se calcule depuis ses sous-éléments \\(dont ${c.ref}\\)`));
    await setProgress(c.id, 50, '2020-01-06', null);
  });

  it('avancement saisi avant de devenir parent : il peut être vidé (seul geste permis sur un parent)', async () => {
    const p = await action('Lot');
    await setProgress(p.id, 40, '2020-01-06', null);
    await action('Tâche', p.id);
    await refused(setProgress(p.id, 60, '2020-01-06', null), p.id, /se calcule depuis ses sous-éléments/);
    const cleared = await setProgress(p.id, 0, null, null);
    expect('percentComplete' in cleared || 'actualStart' in cleared).toBe(false);
  });

  it('date réelle hors de 2000 à 2999 : refusée', async () => {
    const a = await action('A');
    await refused(setProgress(a.id, 10, '1999-12-27', null), a.id, /2000/);
  });

  it('élément supprimé : refusé (IMMUTABLE), restauré : accepté', async () => {
    const a = await action('A');
    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    const e = (await setProgress(a.id, 10, '2020-01-06', null).catch((x) => x)) as { code: string };
    expect(e.code).toBe('IMMUTABLE');
    await app.call('items.restore', { id: a.id, rev: del.rev });
    await setProgress(a.id, 10, '2020-01-06', null);
  });

  it('une extension n’écrit pas l’avancement directement', () => {
    expect(REFUSED_WRITE_CAPABILITIES.has('items.setProgress')).toBe(true);
  });

  it('une fiche ouverte avant la saisie s’enregistre encore (rev inchangé), et garde l’avancement', async () => {
    const a = await action('A');
    await setProgress(a.id, 20, '2020-01-06', null);
    const upd = await app.call('items.update', { id: a.id, rev: a.rev, title: 'A renommée' });
    expect(upd).toMatchObject({ title: 'A renommée', percentComplete: 20, actualStart: '2020-01-06' });
  });
});
