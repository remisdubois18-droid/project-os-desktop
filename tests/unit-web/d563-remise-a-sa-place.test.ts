/** D-563 — « Annuler » une suppression dans le plan du jour : la tâche retrouve sa place, sans déplacer ce qui a bougé depuis. */
import { describe, expect, it } from 'vitest';
import type { MyDay, OwnTask } from '../../src/core/contracts/api/myday';
import { dayView, placesBack } from '../../src/core/domain/day-plan';

const TODAY = '2026-12-24';
const task = (id: string, over: Partial<OwnTask> = {}): OwnTask => ({ id, title: id, dueOn: null, high: false, minutes: null, start: null, repeat: null, doneAt: null, ...over });
const day = (tasks: OwnTask[], planned: [string, string][] = []): MyDay => ({ tasks, entries: planned.map(([id, d]) => ({ kind: 'own', id, day: d, minutes: null, start: null })), timer: null, follows: [] });
const ids = (list: readonly { id: string }[]) => list.map((l) => l.id);

describe('tâches rangées dans le jour', () => {
  const before = dayView(day([task('a'), task('b'), task('c')], [['a', TODAY], ['b', TODAY], ['c', TODAY]]), TODAY).today;
  it('la tâche rendue reprend sa place', () => {
    const now = day([task('b'), task('c'), task('n')], [['b', TODAY], ['c', TODAY], ['n', TODAY]]);
    expect(ids(placesBack(before, now, before[0]!, 'n', TODAY).order)).toEqual(['n', 'b', 'c']);
  });
  it('une voisine supprimée ou passée à un autre jour ne se range plus', () => {
    const now = day([task('c'), task('n')], [['c', '2026-12-28'], ['n', TODAY]]);
    expect(placesBack(before, now, before[0]!, 'n', TODAY)).toEqual({ plan: [], order: [] });
  });
});

describe('tâches montrées par leur échéance, sans jour', () => {
  const due = { dueOn: TODAY };
  const before = dayView(day([task('a', due), task('b', due), task('c', due)]), TODAY).today;
  it('elles prennent une place pour garder l’ordre', () => {
    const { plan, order } = placesBack(before, day([task('b', due), task('c', due), task('n', due)]), before[0]!, 'n', TODAY);
    expect([ids(plan), ids(order)]).toEqual([['n', 'b', 'c'], ['n', 'b', 'c']]);
  });
  it('une voisine terminée ou planifiée plus tard entre-temps reste où elle est', () => {
    const now = day([task('b', due), task('c', { ...due, doneAt: '2026-12-24T09:00:00.000Z' }), task('n', due)], [['b', '2026-12-28']]);
    expect(placesBack(before, now, before[0]!, 'n', TODAY)).toEqual({ plan: [], order: [] });
  });
});
