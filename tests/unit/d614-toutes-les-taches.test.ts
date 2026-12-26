/** D-614 — colonnes communes, passages et filtres du Kanban de tous les projets, sur les méthodes fournies. */
import { describe, expect, it } from 'vitest';
import type { Item, TransitionOption } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { columnOfState, columnOfTask, columnsFor, compareTasks, dueMatches, planMove, tasksOf } from '../../src/core/domain/all-tasks';
import { findWorkflow, typesWithTrait } from '../../src/core/domain/method-model';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { ProjectCache } from '../../src/renderer/api/project-cache';

const latest = (key: string): MethodDefinition => [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].filter((d) => d.key === key).at(-1)!;
const simple = latest('builtin.simple');
const flow = latest('pret.flux');
const blank = latest('builtin.blank');
const free = latest('builtin.board');
const item = (typeKey: string, state: string | null, more: Partial<Item> = {}) => ({ id: 'x', ref: 'A-1', typeKey, state, fields: {}, deletedAt: null, ...more }) as unknown as Item;
const offer = (to: string, more: Partial<TransitionOption> = {}): TransitionOption => ({ to, label: to, allowed: true, commentRequired: false, reasons: [], derogable: false, ...more });
const none: ReadonlySet<string> = new Set();

describe('Colonne commune d’une tâche', () => {
  it('range chaque statut des tâches de toutes les méthodes fournies, sauf les annulés', () => {
    const all = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
    for (const def of all)
      for (const type of typesWithTrait(def, 'action'))
        for (const s of findWorkflow(def, type.key)?.states ?? []) {
          const wanted = s.category === 'cancelled' ? null : s.category === 'done' ? 'done' : s.blocked ? 'blocked' : s.category;
          expect(columnOfState(def, type.key, s.key), `${def.key} ${s.key}`).toBe(wanted);
        }
  });
  it('lit la case « Terminé » d’une carte sans statuts', () => {
    expect(columnOfTask(free, item('carte', null), none)).toBe('none');
    expect(columnOfTask(free, item('carte', null), new Set(['x']))).toBe('done');
  });
  it('laisse de côté la corbeille, les cartes archivées et les autres types', () => {
    const list = [item('action', 'a_faire', { id: '1' }), item('action', 'a_faire', { id: '2', deletedAt: '2026-12-24' }), item('action', 'a_faire', { id: '3' }), item('decision', null, { id: '4' })];
    expect(tasksOf(simple, list, new Set(['3'])).map((i) => i.id)).toEqual(['1']);
  });
});

describe('Ce qui est gardé de chaque projet', () => {
  it('ne relit que le projet changé, et tout après un changement sans projet', async () => {
    const cache = new ProjectCache<string>();
    const read: string[] = [];
    const all = () => Promise.all(['p', 'q'].map((id) => cache.get(id, async () => (read.push(id), id))));
    await all();
    await all();
    expect(read).toEqual(['p', 'q']);
    cache.changed([{ projectId: 'p', entityKind: 'item' }]);
    await all();
    expect(read).toEqual(['p', 'q', 'p']);
    cache.changed([{ projectId: null, entityKind: 'item' }]);
    await all();
    expect(read).toEqual(['p', 'q', 'p', 'p', 'q']);
  });
  it('ne garde ni une lecture commencée avant une écriture, ni un échec', async () => {
    const cache = new ProjectCache<string>();
    let finish: (value: string) => void = () => {};
    const slow = cache.get('p', () => new Promise((r) => (finish = r)));
    cache.changed([{ projectId: 'p', entityKind: 'item' }]);
    finish('avant');
    expect(await slow).toBe('avant');
    expect(await cache.get('p', async () => 'après')).toBe('après');
    await expect(cache.get('q', () => Promise.reject(new Error('non lu')))).rejects.toThrow();
    expect(await cache.get('q', async () => 'lu')).toBe('lu');
  });
});

describe('Passage d’une carte', () => {
  it('connaît les colonnes de chaque méthode', () => {
    expect(columnsFor(blank, typesWithTrait(blank, 'action')[0]!.key)).toEqual(['todo', 'done']);
    expect(columnsFor(flow, typesWithTrait(flow, 'action')[0]!.key)).toContain('blocked');
    expect(columnsFor(free, 'carte')).toEqual(['none', 'done']);
  });
  const todo = item('action', 'a_faire');
  it('prend le statut du projet', () => {
    expect(planMove(simple, todo, 'todo', 'active', [offer('en_cours'), offer('terminee')])).toMatchObject({ kind: 'state', to: 'en_cours' });
    expect(planMove(simple, todo, 'todo', 'todo', [])).toEqual({ kind: 'same' });
  });
  it('demande lequel quand plusieurs statuts vont dans la colonne', () => {
    const states = findWorkflow(flow, 'carte')!.states.filter((s) => columnOfState(flow, 'carte', s.key) === 'active');
    expect(states.length).toBeGreaterThan(1);
    const plan = planMove(flow, item('carte', 'a_faire'), 'todo', 'active', states.map((s) => offer(s.key)));
    expect(plan).toEqual({ kind: 'choose', options: states.map((s) => ({ to: s.key, label: s.label })) });
  });
  it('dit pourquoi la carte reste', () => {
    const type = typesWithTrait(blank, 'action')[0]!.key;
    expect(planMove(blank, item(type, findWorkflow(blank, type)!.initial), 'todo', 'blocked', [])).toMatchObject({ kind: 'refused', why: expect.stringContaining('« Bloqué »') });
    expect(planMove(simple, todo, 'todo', 'done', [offer('terminee', { allowed: false, reasons: ['Il manque un responsable.'], derogable: true })])).toEqual({ kind: 'refused', why: 'Il manque un responsable. Une exception justifiée se demande dans la fiche.' });
    expect(planMove(simple, todo, 'todo', 'done', [])).toMatchObject({ kind: 'refused', why: expect.stringContaining('« À faire »') });
  });
  it('coche ou décoche une carte sans statuts', () => {
    expect(planMove(free, item('carte', null), 'none', 'done', [])).toEqual({ kind: 'box', done: true });
    expect(planMove(free, item('carte', null), 'done', 'none', [])).toEqual({ kind: 'box', done: false });
    expect(planMove(free, item('carte', null), 'none', 'active', []).kind).toBe('refused');
  });
});

describe('Filtre et ordre', () => {
  it('filtre par échéance', () => {
    const t = '2026-12-24';
    expect(dueMatches('late', '2026-12-23', true, t)).toBe(true);
    // Une réunion passée a une date, mais aucune marque de retard : le filtre ne la garde pas.
    expect(dueMatches('late', '2026-12-23', false, t)).toBe(false);
    expect(dueMatches('week', '2026-12-30', false, t)).toBe(true);
    expect(dueMatches('week', '2026-12-31', false, t)).toBe(false);
    expect(dueMatches('none', null, false, t)).toBe(true);
  });
  it('met l’échéance la plus proche en tête, les dernières terminées en tête de « Terminé »', () => {
    const a = { due: '2026-12-30', updatedAt: '2026-12-01', ref: 'A' };
    const b = { due: null, updatedAt: '2026-12-02', ref: 'B' };
    expect([b, a].sort((x, y) => compareTasks('todo', x, y))).toEqual([a, b]);
    expect([a, b].sort((x, y) => compareTasks('done', x, y))).toEqual([b, a]);
  });
});
