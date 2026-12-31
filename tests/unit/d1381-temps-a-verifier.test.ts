/** D-1381 : plus d'une journée le même jour, ou un jour à venir, se dit avant d'enregistrer. Rien n'est refusé. */
import { describe, expect, it } from 'vitest';
import type { TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { timeDoubts } from '../../src/core/timesheets/doubts';
import { draftChanges, enteredDays, typeCell, type Draft } from '../../src/renderer/features/timesheets/model';

const TODAY = '2026-12-30';
const [TUE, WED, THU] = ['2026-12-29', '2026-12-30', '2026-12-31'] as const;
const row = (itemId: string, cells: [string, number][] = []): TimesheetWeekRow => ({ itemId, ref: itemId, title: itemId, typeKey: 'action', status: 'open', cells: cells.map(([day, quantity]) => ({ day, quantity })) }) as TimesheetWeekRow;
/** Ce que la semaine dit après ces saisies : [élément, jour, texte tapé]. */
function said(rows: TimesheetWeekRow[], typed: [string, string, string][], unit = 'j'): string | null {
  const draft = typed.reduce<Draft>((d, [id, day, text]) => typeCell(d, rows.find((r) => r.itemId === id)!, day, text), new Map());
  const week = { rows, days: [TUE, WED, THU], review: null } as unknown as Parameters<typeof draftChanges>[0];
  return timeDoubts(enteredDays([{ unit, rows, draft, entries: draftChanges(week, draft).entries }]), TODAY);
}

describe('D-1381 — ce qui se vérifie avant d’enregistrer un temps', () => {
  it('neuf jours dans une case, ou deux cases qui font plus d’un jour', () => {
    expect(said([row('a')], [['a', TUE, '9']])).toBe('À vérifier : le mardi 29 décembre (9 j, plus d’une journée). Vous pouvez enregistrer quand même.');
    expect(said([row('a', [[TUE, 0.75]]), row('b')], [['b', TUE, '0,5']])).toContain('1,25 j, plus d’une journée');
    expect(said([row('a', [[TUE, 0.5]]), row('b')], [['b', TUE, '0,5']])).toBeNull();
  });
  it('un jour à venir ; aujourd’hui et hier ne disent rien', () => {
    expect(said([row('a')], [['a', THU, '1']])).toBe('À vérifier : le jeudi 31 décembre (jour à venir). Vous pouvez enregistrer quand même.');
    expect(said([row('a')], [['a', WED, '1'], ['a', TUE, '1']])).toBeNull();
    expect(said([row('a')], [['a', THU, '2'], ['a', TUE, '3']])).toBe('À vérifier : le mardi 29 décembre (3 j, plus d’une journée), le jeudi 31 décembre (2 j, plus d’une journée ; jour à venir). Vous pouvez enregistrer quand même.');
  });
  it('en heures, au-delà de 24 ; une autre unité ne se juge pas', () => {
    expect(said([row('a')], [['a', TUE, '10']], 'h')).toBeNull();
    expect(said([row('a')], [['a', TUE, '25']], 'h')).toContain('plus de 24 heures');
    expect(said([row('a')], [['a', TUE, '40']], 'points')).toBeNull();
  });
  it('un temps déjà enregistré, ou retiré, ne se rappelle pas', () => {
    expect(said([row('a', [[TUE, 9]])], [])).toBeNull();
    expect(said([row('a', [[THU, 1]])], [['a', THU, '']])).toBeNull();
  });
  it('plusieurs projets : les temps du jour s’ajoutent par unité', () => {
    const [a, b] = [row('a', [[TUE, 0.75]]), row('b')];
    const draft = typeCell(new Map(), b, TUE, '0,5');
    const week = { rows: [b], days: [TUE], review: null } as unknown as Parameters<typeof draftChanges>[0];
    const days = (unit: string) => enteredDays([{ unit, rows: [a], draft: new Map(), entries: [] }, { unit: 'j', rows: [b], draft, entries: draftChanges(week, draft).entries }]);
    expect(timeDoubts(days('j'), TODAY)).toContain('1,25 j');
    expect(timeDoubts(days('h'), TODAY)).toBeNull();
  });
});
