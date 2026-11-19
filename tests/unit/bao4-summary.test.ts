/**
 * BAO-4 étape 1 (UC-18) — aide pure « prévu, réalisé, reste à faire, écart » (`src/core/timesheets/summary.ts`), sans base ni horloge.
 * Mutations visées : reste négatif (borne à zéro retirée), réestimation ignorée, élément terminé ou annulé mal traité.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { resolveFinanceConfig } from '../../src/core/finance';
import { findWorkflow } from '../../src/core/domain/method-model';
import { remainingSourceText, summarize, type RemainingEstimate, type TimeEntry } from '../../src/core/timesheets/summary';
import { nonWorkedText, weekDays } from '../../src/core/timesheets';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

const def = pilotageSimpleMethod();
const workload = resolveFinanceConfig(def).config!.workload!;
const states = findWorkflow(def, 'action')!.states;
const stateOf = (category: string) => states.find((s) => s.category === category)!.key;
const OPEN = states.find((s) => s.category !== 'done' && s.category !== 'cancelled')!.key;

let seq = 0;
const item = (id: string, over: Partial<Item> & { charge?: number | null } = {}): Item => {
  const { charge, ...rest } = over;
  return {
    id,
    projectId: 'p1',
    typeKey: 'action',
    ref: `A-${++seq}`,
    title: `Action ${id}`,
    state: OPEN,
    fields: charge === null ? {} : { charge: charge ?? 10 },
    phase: null,
    origin: { kind: 'manual' } as Item['origin'],
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'x',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'x',
    rev: 1,
    deletedAt: null,
    ...rest,
  };
};
const time = (itemId: string, quantity: number, over: Partial<TimeEntry> = {}): TimeEntry => ({ itemId, personId: 'claire', day: '2026-11-16', quantity, unit: 'j', ...over });
const estimate = (itemId: string, remaining: number, over: Partial<RemainingEstimate> = {}): RemainingEstimate => ({ itemId, remaining, unit: 'j', estimatedAt: '2026-11-17T09:00:00.000Z', estimatedBy: 'Paul', ...over });
const row = (items: Item[], entries: TimeEntry[] = [], estimates: RemainingEstimate[] = []) => summarize(def, workload, items, entries, estimates).rows[0]!;

describe('BAO-4 : prévu, réalisé, reste à faire, écart', () => {
  it('10 j prévus, 4 j passés : 6 j restants calculés, écart nul', () => {
    const r = row([item('a')], [time('a', 1.5), time('a', 2.5, { day: '2026-11-17' })]);
    expect(r).toMatchObject({ planned: 10, actual: 4, remaining: 6, remainingSource: 'computed', variance: 0 });
    expect(remainingSourceText(r)).toBe('calculé');
  });

  it('réalisé au-delà du prévu : le reste à faire est nul, jamais négatif, et l’écart dit le dépassement', () => {
    const r = row([item('a')], [time('a', 12)]);
    expect(r.remaining).toBe(0);
    expect(r.variance).toBe(2);
  });

  it('reste réestimé : il passe avant le calcul, sa source est dite, l’écart en tient compte ; retiré, le calcul revient', () => {
    const r = row([item('a')], [time('a', 4)], [estimate('a', 9)]);
    expect(r).toMatchObject({ remaining: 9, remainingSource: 'reestimated', variance: 3, estimate: { remaining: 9, estimatedBy: 'Paul' } });
    expect(remainingSourceText(r)).toBe('réestimé par Paul le 17/11/2026');
    expect(row([item('a')], [time('a', 4)])).toMatchObject({ remaining: 6, remainingSource: 'computed', estimate: null });
  });

  it('élément terminé : reste nul, même réestimé ; élément annulé : ni reste ni écart, le réalisé reste dit', () => {
    const done = row([item('a', { state: stateOf('done') })], [time('a', 4)], [estimate('a', 9)]);
    expect(done).toMatchObject({ status: 'done', remaining: 0, remainingSource: 'done', variance: -6 });
    expect(remainingSourceText(done)).toBe('élément terminé');
    const cancelled = row([item('a', { state: stateOf('cancelled') })], [time('a', 4)], [estimate('a', 9)]);
    expect(cancelled).toMatchObject({ status: 'cancelled', actual: 4, remaining: null, remainingSource: 'cancelled', variance: null });
    expect(remainingSourceText(cancelled)).toBe('élément annulé');
  });

  it('élément sans prévu : réalisé seul, sans reste ni écart ; réestimé, le reste est dit sans écart', () => {
    expect(row([item('a', { charge: null })], [time('a', 3)])).toMatchObject({ planned: null, actual: 3, remaining: null, remainingSource: 'none', variance: null });
    expect(row([item('a', { charge: null })], [time('a', 3)], [estimate('a', 2)])).toMatchObject({ planned: null, remaining: 2, remainingSource: 'reestimated', variance: null });
  });

  it('un temps ou une réestimation d’une autre unité n’est ni compté ni converti, et c’est compté à part', () => {
    const s = summarize(def, workload, [item('a')], [time('a', 4), time('a', 8, { unit: 'h', day: '2026-11-18' })], [estimate('a', 2, { unit: 'h' })]);
    expect(s.rows[0]).toMatchObject({ actual: 4, remaining: 6, remainingSource: 'computed', otherUnitEntries: 1 });
    expect(s.otherUnitEntries).toBe(1);
    expect(s.otherUnitEstimates).toBe(1);
  });

  it('élément supprimé ou d’un type sans charge : ni ligne ni total ; ses temps ne comptent pas', () => {
    const s = summarize(def, workload, [item('a'), item('b', { deletedAt: '2026-11-01T00:00:00.000Z' }), item('c', { typeKey: 'decision' })], [time('a', 1), time('b', 5), time('c', 7)], []);
    expect(s.rows.map((r) => r.itemId)).toEqual(['a']);
    expect(s.totals).toMatchObject({ planned: 10, actual: 1, remaining: 9, variance: 0 });
  });

  it('réalisé par personne : une ligne par personne, somme égale au réalisé ; totaux du tableau', () => {
    const s = summarize(def, workload, [item('a'), item('b', { charge: 2 })], [time('a', 1), time('a', 2, { personId: 'paul' }), time('a', 0.5, { day: '2026-11-17' }), time('b', 3)], []);
    expect(s.rows[0]!.byPerson).toEqual([
      { personId: 'claire', actual: 1.5 },
      { personId: 'paul', actual: 2 },
    ]);
    expect(s.totals).toEqual({ planned: 12, actual: 6.5, remaining: 6.5, variance: 1 });
  });

  it('sommes sans écart de virgule flottante (0,1 + 0,2)', () => {
    expect(row([item('a', { charge: 1 })], [time('a', 0.1), time('a', 0.2, { day: '2026-11-17' })])).toMatchObject({ actual: 0.3, remaining: 0.7 });
  });
});

describe('BAO-4 : semaine et jour non travaillé', () => {
  it('la semaine d’un jour va du lundi au dimanche', () => {
    expect(weekDays('2026-11-19')).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']);
    expect(weekDays('2026-11-22')[0]).toBe('2026-11-16');
    expect(weekDays('2026-11-23')[0]).toBe('2026-11-23');
  });

  it('phrase d’un temps saisi un jour non travaillé : permis, signalé, sans mot d’évaluation', () => {
    const cal = createWorkCalendar({ weeks: [[1, 2, 3, 4, 5]], closed: [{ from: '2026-11-18', to: '2026-11-18' }] });
    expect(nonWorkedText(cal, '2026-11-18', 'Claire')).toBe('Le mercredi 18 novembre n’est pas un jour travaillé de Claire (jours de travail) : le temps saisi est gardé tel quel.');
    expect(nonWorkedText(cal, '2026-11-21', 'Claire')).toContain('samedi 21 novembre');
    expect(nonWorkedText(cal, '2026-11-19', 'Claire')).toBeNull();
    // Jours de travail non lus : rien n'est signalé (jamais un calendrier recalculé).
    expect(nonWorkedText(null, '2026-11-21', 'Claire')).toBeNull();
  });
});
