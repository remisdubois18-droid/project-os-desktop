/**
 * D-1365 (UC-18) — l'avancement noté compte dans la charge : 10 jours faits à 80 % en laissent 2. Sans reste réestimé, le plus petit des deux restes
 * vaut (temps notés, avancement) ; le tableau « Temps » et ses écarts restent mesurés aux temps notés ; « À replanifier » propose des dates d'après ce
 * même reste. Nombres écrits en dur. Mutations visées : charge entière malgré l'avancement, réestimation écrasée, écart du tableau faussé.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { lateItems, leftToDo, remainingByItem, remainingSourceText, summarize, type RemainingEstimate, type TimeEntry } from '../../src/core/timesheets';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.d1365', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const workload = state.config!.workload!;
const doneState = findWorkflow(def, 'action')!.states.find((s) => s.category === 'done')!.key;
const TODAY = '2026-10-06';
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq += 1;
  return { id: `id-${seq}`, projectId: 'p', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const time = (itemId: string, quantity: number): TimeEntry => ({ itemId, personId: 'm', day: '2026-10-05', quantity, unit: 'j' });
const estimate = (itemId: string, remaining: number): RemainingEstimate => ({ itemId, remaining, unit: 'j', estimatedAt: '2026-10-05T08:00:00.000Z', estimatedBy: 'Marie Durand' });
const total = (item: Item, times: TimeEntry[] = [], estimates: RemainingEstimate[] = []) => {
  const rows = summarize(def, workload, [item], times, estimates).rows;
  return computeWorkload(def, state, [item], {}, undefined, null, null, { asOf: TODAY, byItem: remainingByItem(rows) }).resources[0]?.total ?? 0;
};
const FIELDS = { responsable: 'Marie Durand', charge: 10, debut: '2026-10-05', echeance: '2026-10-16' };

describe('D-1365 — l’avancement compte dans la charge', () => {
  it('10 j faits à 80 % comptent pour 2 j, répartis à partir d’aujourd’hui', () => {
    const a = action(FIELDS, { percentComplete: 80, actualStart: '2026-10-05' });
    const rows = summarize(def, workload, [a], [], []).rows;
    const w = computeWorkload(def, state, [a], {}, undefined, null, null, { asOf: TODAY, byItem: remainingByItem(rows) });
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 2]]);
    // Mardi 6 à vendredi 9 : 4 jours ; lundi 12 à vendredi 16 : 5 jours.
    expect(w.resources[0]!.cells.map((c) => [c.period, c.load])).toEqual([['2026-10-05', 0.89], ['2026-10-12', 1.11]]);
    expect(w.explanations.join(' ')).toContain('10 jours faits à 80 % comptent pour 2');
  });

  it('le reste réestimé passe avant ; sans lui, le plus petit des deux restes vaut', () => {
    const a = action(FIELDS, { percentComplete: 80, actualStart: '2026-10-05' });
    expect(total(a, [], [estimate(a.id, 5)])).toBe(5);
    expect(total(a, [time(a.id, 3)])).toBe(2);
    expect(total(a, [time(a.id, 9)])).toBe(1);
  });

  it('rien de noté : charge entière ; 100 % sans statut terminé : plus rien à faire ; terminé : hors de la charge', () => {
    expect(total(action(FIELDS))).toBe(10);
    expect(total(action(FIELDS, { percentComplete: 0, actualStart: '2026-10-05' }))).toBe(10);
    expect(total(action(FIELDS, { percentComplete: 100, actualStart: '2026-10-05', actualEnd: '2026-10-06' }))).toBe(0);
    expect(total(action(FIELDS, { percentComplete: 80, state: doneState }))).toBe(0);
  });

  it('l’avancement noté avant que l’élément ait des sous-éléments ne réduit plus sa propre charge', () => {
    const a = action(FIELDS, { percentComplete: 80, actualStart: '2026-10-05' });
    expect(leftToDo(summarize(def, workload, [a], [], []).rows[0]!)).toBe(2);
    expect(leftToDo(summarize(def, workload, [a], [], [], new Set([a.id])).rows[0]!)).toBe(10);
  });

  it('le tableau « Temps » garde son reste et son écart, et dit ce que la charge compte', () => {
    const a = action(FIELDS, { percentComplete: 80, actualStart: '2026-10-05' });
    const { rows: [row], totals } = summarize(def, workload, [a], [], []);
    expect(row).toMatchObject({ remaining: 10, remainingSource: 'computed', variance: 0, progress: { percent: 80, left: 2 } });
    expect(totals.remaining).toBe(10);
    expect(remainingSourceText(row!)).toBe('calculé ; 2 dans la charge (80 % fait)');
    expect(leftToDo(row!)).toBe(2);
    // Un avancement qui ne retire rien de plus que les temps notés ne se dit pas.
    const more = summarize(def, workload, [action({ ...FIELDS, charge: 10 }, { id: 'x', percentComplete: 10 })], [time('x', 5)], []).rows[0]!;
    expect(more.progress).toBeUndefined();
    expect(remainingSourceText(more)).toBe('calculé');
  });

  it('temps prévu épuisé sans être fini (D-1467) : il reste la part non faite, pas rien ; l’écart du tableau ne bouge pas', () => {
    const half = action(FIELDS, { percentComplete: 50, actualStart: '2026-10-05' });
    expect(total(half, [time(half.id, 10)])).toBe(5);
    expect(total(half, [time(half.id, 14)])).toBe(5);
    const row = summarize(def, workload, [half], [time(half.id, 14)], []).rows[0]!;
    expect(row).toMatchObject({ remaining: 0, variance: 4, progress: { percent: 50, left: 5, spent: true } });
    expect(remainingSourceText(row)).toBe('calculé ; 5 dans la charge (50 % fait, temps prévu épuisé)');
    expect(lateItems([{ ...row, start: '2026-09-28', end: '2026-10-02' }], TODAY)).toHaveLength(1);
    // Le reste réestimé passe avant ; fini à 100 %, sans avancement, ou devenu parent : rien de plus que le reste calculé.
    expect(total(half, [time(half.id, 14)], [estimate(half.id, 2)])).toBe(2);
    expect(total(action(FIELDS, { id: 'full', percentComplete: 100, actualStart: '2026-10-05' }), [time('full', 14)])).toBe(0);
    expect(total(action(FIELDS, { id: 'none' }), [time('none', 14)])).toBe(0);
    expect(leftToDo(summarize(def, workload, [half], [time(half.id, 14)], [], new Set([half.id])).rows[0]!)).toBe(0);
  });

  it('« À replanifier » : une tâche finie à 100 %, fin passée, n’est plus à replanifier ; à 80 %, elle l’est', () => {
    const late = { start: '2026-09-28', end: '2026-10-02' };
    const row = (percentComplete: number) => ({ ...summarize(def, workload, [action(FIELDS, { percentComplete })], [], []).rows[0]!, ...late });
    expect(lateItems([row(100)], TODAY)).toEqual([]);
    expect(lateItems([row(80)], TODAY)).toHaveLength(1);
  });
});
