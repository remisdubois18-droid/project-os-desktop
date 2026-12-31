/**
 * D-1465 (UC-19, UC-16) — report d'une demande de changement sur un élément découpé : ce sont ses sous-éléments encore à faire qui sont repoussés, puis ce
 * qui les suit ; ses dates propres ne bougent pas. Dates comptées à la main, lundi à vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 24 ve, 27 lu, 31 ve).
 * Mutations visées : dates propres du lot écrites, sous-élément fini repoussé, début du lot jugé sous-élément par sous-élément.
 */
import { describe, expect, it } from 'vitest';
import { compareOptions, planChangeReport, type OptionInput, type ReportInput } from '../../src/core/changes/report-plan';
import type { CriticalPathLink } from '../../src/core/domain/critical-path';
import { shiftTree } from '../../src/core/domain/parent-links';
import type { ShiftTask } from '../../src/core/domain/successor-shift';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
type Row = ShiftTask & { parent?: string };
const task = (id: string, start: string | null, end: string | null, extra: Partial<Row> = {}): Row => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...extra });
/** Comme l'écran (`planInputOf`) : les liens d'un parent valent pour ses sous-éléments. */
function input(rows: Row[], links: CriticalPathLink[]): Omit<ReportInput, 'approved' | 'delay' | 'affected'> {
  const tree = shiftTree(new Map(rows.map((r) => [r.id, r.parent ?? null])), links, new Set(rows.filter((r) => r.category !== 'cancelled').map((r) => r.id)));
  return { tasks: rows, links: tree.links, bars: tree.bars, calendar: week };
}
const report = (rows: Row[], links: CriticalPathLink[], affected: string[], n = 5) => {
  const r = planChangeReport({ ...input(rows, links), approved: true, delay: { kind: 'value', value: n }, affected });
  if (r.status !== 'ok') throw new Error(r.status);
  return { steps: r.steps.map((s) => [s.id, s.days, s.start, s.end, s.direct ? (s.within ?? 'direct') : 'suite']), kept: r.kept };
};

/** Lot du 13 au 17 par ses propres dates, mais dont les deux sous-tâches vont jusqu'au 24 ; « suite » attend le lot. */
const lot = task('lot', '2031-10-13', '2031-10-17');
const a = task('a', '2031-10-13', '2031-10-17', { parent: 'lot' });
const b = task('b', '2031-10-20', '2031-10-24', { parent: 'lot' });
const next = task('suite', '2031-10-27', '2031-10-28');
const links: CriticalPathLink[] = [{ pred: 'a', succ: 'b' }, { pred: 'lot', succ: 'suite' }];

describe('D-1465 — la demande concerne un élément découpé', () => {
  it('ses sous-éléments et ce qui le suit reculent ; le lot lui-même n’est pas écrit', () => {
    expect(report([lot, a, b, next], links, ['lot'])).toEqual({
      steps: [
        ['a', 5, '2031-10-20', '2031-10-24', 'lot'],
        ['b', 5, '2031-10-27', '2031-10-31', 'lot'],
        ['suite', 5, '2031-11-03', '2031-11-04', 'suite'],
      ],
      kept: [],
    });
  });

  it('un sous-élément fini ou annulé ne bouge pas ; tous finis, rien ne bouge et c’est dit', () => {
    const done = { category: 'done' as const };
    expect(report([lot, { ...a, ...done }, b, next], links, ['lot']).steps.map((s) => s[0])).toEqual(['b', 'suite']);
    expect(report([lot, { ...a, category: 'cancelled' }, b, next], links, ['lot']).steps.map((s) => s[0])).toEqual(['b', 'suite']);
    expect(report([lot, { ...a, ...done }, { ...b, ...done }, next], links, ['lot'])).toEqual({ steps: [], kept: [{ id: 'lot', reason: 'below_done' }] });
  });

  it('sans sous-élément daté, le lot est à ses propres dates, comme dans le Gantt ; sans date propre, ses sous-éléments suffisent', () => {
    const undated = [task('a', null, null, { parent: 'lot' }), task('b', null, null, { parent: 'lot' })];
    expect(report([lot, ...undated], [], ['lot']).steps).toEqual([['lot', 5, '2031-10-20', '2031-10-24', 'direct']]);
    expect(report([task('lot', null, null), a, b, next], links, ['lot']).steps.map((s) => s[0])).toEqual(['a', 'b', 'suite']);
  });

  it('sous-lots : seules les tâches du bas bougent ; un sous-élément nommé aussi par la demande ne bouge qu’une fois', () => {
    const rows = [task('chantier', '2031-10-13', '2031-10-17'), { ...lot, parent: 'chantier' }, a, b, next];
    expect(report(rows, links, ['chantier', 'b']).steps).toEqual([
      ['b', 5, '2031-10-27', '2031-10-31', 'direct'],
      ['a', 5, '2031-10-20', '2031-10-24', 'chantier'],
      ['suite', 5, '2031-11-03', '2031-11-04', 'suite'],
    ]);
  });

  it('une tâche qui attend le début du lot recule d’autant que lui, même si ses sous-éléments ne commencent pas le même jour', () => {
    const rows = [lot, a, { ...b, start: '2031-10-15' }, task('pilotage', '2031-10-13', '2031-10-14')];
    const wait = [{ pred: 'lot', succ: 'pilotage', type: 'ss' as const }];
    expect(report(rows, wait, ['lot']).steps.at(-1)).toEqual(['pilotage', 5, '2031-10-20', '2031-10-21', 'suite']);
    // Les deux sous-éléments nommés par la demande, sans le lot : même résultat.
    expect(report(rows, wait, ['a', 'b']).steps.at(-1)).toEqual(['pilotage', 5, '2031-10-20', '2031-10-21', 'suite']);
    // Un seul nommé : le lot commence le jour où commence l'autre.
    expect(report(rows, wait, ['a']).steps.at(-1)).toEqual(['pilotage', 2, '2031-10-15', '2031-10-16', 'suite']);
  });

  it('comparer deux options : la fin du projet recule avec les sous-éléments du lot', () => {
    const option = (id: string, days: number): OptionInput => ({ id, ref: id, title: id, status: 'pending' as never, delay: { kind: 'value', value: days }, cost: { kind: 'value', value: 0 }, affected: ['lot'], approver: { kind: 'none' } });
    const r = compareOptions({ ...input([lot, a, b, next], links), options: [option('o1', 5), option('o2', 1)], budget: { lineTypes: 0, envelopeField: null, envelopeValue: undefined } });
    expect(r.options.map((o) => o.end)).toEqual([
      { before: '2031-10-28', after: '2031-11-04', days: 5 },
      { before: '2031-10-28', after: '2031-10-29', days: 1 },
    ]);
  });
});
