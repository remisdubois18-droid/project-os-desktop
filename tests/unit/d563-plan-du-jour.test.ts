/** D-562, D-563 — ce que le plan du jour montre, l'ordre, les conversions de durée. */
import { describe, expect, it } from 'vitest';
import type { DayEntry, MyDay, OwnTask } from '../../src/core/contracts/api/myday';
import { dayView, highPriority, quickType, reordered } from '../../src/core/domain/day-plan';
import { elapsedMinutes, quantityOf, tracksTime, unitKind } from '../../src/core/timesheets/convert';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

const today = '2026-12-24';
const own = (id: string, more: Partial<OwnTask> = {}): OwnTask => ({ id, title: id, dueOn: null, high: false, minutes: null, start: null, repeat: null, doneAt: null, ...more });
const item = (id: string, day: string, closed = false, minutes: number | null = null): DayEntry => ({ kind: 'item', id, day, minutes, start: null, item: { projectId: 'p', projectName: 'P', projectCode: null, ref: id, title: id, typeKey: 'action', dueOn: null, closed } });
const plan = (id: string, day: string): DayEntry => ({ kind: 'own', id, day, minutes: null, start: null });
const ids = (d: Partial<MyDay>) => {
  const v = dayView({ entries: [], tasks: [], timer: null, follows: [], ...d }, today);
  return { today: v.today.map((l) => l.id), later: v.later.map((l) => l.id), done: v.done.map((l) => l.id), minutes: v.minutes, unknown: v.unknown };
};

describe('D-563 — plan du jour', () => {
  it('ce qui n’est pas fait suit ; ce qui a été fait un autre jour s’efface', () => {
    expect(ids({ entries: [item('hier', '2026-12-23', false, 30), item('hier-fait', '2026-12-23', true), item('jour', today, false, 45), item('jour-fait', today, true, 60), item('demain', '2026-12-25')] })).toEqual({ today: ['hier', 'jour', 'jour-fait'], later: ['demain'], done: [], minutes: 75, unknown: 0 });
  });
  it('une tâche personnelle arrive seule à son échéance, sauf si elle est prévue un autre jour', () => {
    const tasks = [own('due', { dueOn: today }), own('due-demain', { dueOn: '2026-12-25' }), own('libre'), own('replacee', { dueOn: today }), own('finie', { doneAt: '2026-12-20T10:00:00.000Z' })];
    expect(ids({ tasks, entries: [plan('replacee', '2026-12-28')] })).toEqual({ today: ['due'], later: ['replacee', 'due-demain', 'libre'], done: ['finie'], minutes: 0, unknown: 1 });
  });
  it('ranger une ligne à la place d’une autre', () => {
    const l = ['a', 'b', 'c'].map((id) => ({ id }));
    expect(reordered(l, 'c', 'a')?.map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(reordered(l, 'a', 'b')?.map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect([reordered(l, 'a', 'a'), reordered(l, 'x', 'a')]).toEqual([null, null]);
  });
  it('type et priorité d’une tâche ajoutée en une ligne, lus dans la méthode', () => {
    const def = pilotageSimpleMethod();
    const type = quickType(def)!;
    expect(type.key).toBe('action');
    expect(highPriority(type)).toEqual({ key: 'priorite', value: 'haute' });
    const strict = { ...def, objectTypes: def.objectTypes.map((t) => ({ ...t, fields: t.fields.map((f) => (f.key === 'responsable' ? { ...f, required: true } : f)) })) };
    expect(quickType(strict)).toBeNull();
    expect([tracksTime(def, 'action'), tracksTime(def, 'risque'), tracksTime({ ...def, modules: undefined } as never, 'action')]).toEqual([true, false, false]);
  });
});

describe('D-562 — durées', () => {
  it('heures et jours se convertissent, rien d’autre', () => {
    expect(['h', 'Heures', 'j', 'jours', 'j.h', 'points'].map(unitKind)).toEqual(['hours', 'hours', 'days', 'days', 'days', null]);
    expect([quantityOf(90, 'h', 7), quantityOf(210, 'j', 7), quantityOf(60, 'j', 8), quantityOf(60, 'points', 7), quantityOf(60, 'j', 0)]).toEqual([1.5, 0.5, 0.13, null, null]);
  });
  it('minuteur : une minute au moins, même si l’horloge recule', () => {
    const at = '2026-12-24T09:00:00.000Z';
    expect([elapsedMinutes(at, Date.parse(at) + 42 * 60_000), elapsedMinutes(at, Date.parse(at) + 5_000), elapsedMinutes(at, Date.parse(at) - 60_000)]).toEqual([42, 1, 1]);
  });
});
