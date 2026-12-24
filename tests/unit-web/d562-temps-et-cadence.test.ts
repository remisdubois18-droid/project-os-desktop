/**
 * D-562 et D-564 : le temps s'ajoute à celui relu dans le même lot, le minuteur s'arrête avec lui ou pas du tout ; l'échéance suivante montrée
 * est celle qui sera vraiment posée.
 */
import { describe, expect, it } from 'vitest';
import type { DueRepeatRecord } from '../../src/core/contracts/api/automations';
import { dueAfter } from '../../src/renderer/features/projects/CadenceFields';
import { addTime, type AddedTime } from '../../src/renderer/features/projects/time/add-time';

const DAY = '2026-12-24';
const base: AddedTime = { projectId: 'p1', itemId: 'i1', day: DAY, quantity: 1.5, unit: 'h', personId: 'moi', stopTimer: true };

/** Partie locale simulée : une semaine, et les gestes reçus. */
function local(over: { unit?: string; refuse?: string; cells?: Array<{ day: string; quantity: number }> } = {}) {
  const calls: Array<[string, unknown]> = [];
  const invoke = async (method: string, params?: unknown, batch?: string): Promise<unknown> => {
    calls.push([method, params]);
    if (method === 'batch.begin') return { id: 'lot' };
    if (!method.startsWith('batch.')) expect(batch).toBe('lot');
    if (method === over.refuse) throw new Error('refusé');
    if (method === 'timesheets.week') return { unit: over.unit ?? 'h', rows: [{ itemId: 'i1', cells: over.cells ?? [{ day: DAY, quantity: 2 }] }] };
    return {};
  };
  return { calls, invoke, names: () => calls.map(([m]) => m) };
}

describe('ajouter un temps passé (D-562)', () => {
  it('le temps du jour, relu dans le lot, est gardé et augmenté ; le minuteur s’arrête dans le même lot', async () => {
    const l = local({ cells: [{ day: '2026-12-23', quantity: 9 }, { day: DAY, quantity: 2 }] });
    await addTime(base, l.invoke);
    expect(l.names()).toEqual(['batch.begin', 'timesheets.week', 'timesheets.set', 'myday.clearTimer', 'batch.commit']);
    expect(l.calls[1]![1]).toEqual({ projectId: 'p1', weekOf: DAY });
    expect(l.calls[2]![1]).toMatchObject({ entries: [{ itemId: 'i1', day: DAY, quantity: 3.5 }], expectedPersonId: 'moi' });
  });

  it('lecture refusée : rien n’est écrit', async () => {
    const l = local({ refuse: 'timesheets.week' });
    await expect(addTime(base, l.invoke)).rejects.toThrow('refusé');
    expect(l.names()).toEqual(['batch.begin', 'timesheets.week', 'batch.abort']);
  });

  it('arrêt du minuteur refusé : le temps n’est pas gardé non plus, il ne comptera pas deux fois', async () => {
    const l = local({ refuse: 'myday.clearTimer' });
    await expect(addTime(base, l.invoke)).rejects.toThrow('refusé');
    expect(l.names().at(-1)).toBe('batch.abort');
    expect(l.names()).not.toContain('batch.commit');
  });

  it('unité changée entre-temps : rien n’est écrit ; saisie à la main : le minuteur n’est pas touché', async () => {
    const changed = local({ unit: 'jours' });
    await expect(addTime(base, changed.invoke)).rejects.toThrow('vient de changer');
    expect(changed.names()).not.toContain('timesheets.set');
    const byHand = local();
    await addTime({ ...base, stopTimer: false }, byHand.invoke);
    expect(byHand.names()).not.toContain('myday.clearTimer');
  });
});

describe('échéance suivante montrée (D-564)', () => {
  const saved = { unit: 'month', every: 1, anchorDay: 31 } as DueRepeatRecord;
  it('le 31 gardé après un mois court', () => {
    expect(dueAfter({ unit: 'month', every: 1, anchorDay: 28 }, saved, '2027-02-28', '2027-02-20')).toBe('2027-03-31');
    expect(dueAfter({ unit: 'month', every: 1, anchorDay: 28 }, null, '2027-02-28', '2027-02-20')).toBe('2027-03-28');
  });
  it('en retard de plusieurs périodes : la première date qui n’est pas passée', () => {
    expect(dueAfter({ unit: 'week', every: 1, anchorDay: 1 }, null, '2026-12-01', DAY)).toBe('2026-12-29');
  });
  it('sans échéance ou en jours de travail : rien à montrer', () => {
    expect(dueAfter({ unit: 'week', every: 1, anchorDay: 1 }, null, null, DAY)).toBeNull();
    expect(dueAfter({ unit: 'workday', every: 1, anchorDay: 1 }, null, DAY, DAY)).toBeNull();
  });
});
