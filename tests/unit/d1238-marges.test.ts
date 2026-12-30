/** D-1238 — marges : dates imposées, tâche découpée reliée par son début, opportunité sans tâche liée (UC-16, UC-17). Février 2027, lundi à vendredi. */
import { describe, expect, it } from 'vitest';
import { criticalPath, type CriticalPathTask } from '../../src/core/domain/critical-path';
import { withParentLinks } from '../../src/core/domain/parent-links';
import { CONSTRAINT_TYPES, type TaskConstraint } from '../../src/core/domain/task-constraint';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { chanceBy, chanceOfEnd } from '../../src/core/whatif/chance';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const float = (tasks: CriticalPathTask[], id: string, links: Parameters<typeof criticalPath>[0]['links'] = []) => criticalPath({ tasks, links, calendar: week }).tasks.find((t) => t.id === id)!;

describe('D-1238 : une date imposée borne la marge comme une date limite', () => {
  const end = { id: 'z', start: '2027-03-05', end: '2027-03-05' };
  const held = (constraint: TaskConstraint | null) => float([{ id: 'a', start: '2027-02-01', end: '2027-02-03', constraint }, end], 'a');
  it.each([
    ['fnlt', '2027-02-03', 0],
    ['mfo', '2027-02-03', 0],
    ['fnlt', '2027-02-05', 2],
    // Le début borné se reporte sur la fin par la durée : trois jours.
    ['snlt', '2027-02-01', 0],
    ['mso', '2027-02-01', 0],
    ['snlt', '2027-02-04', 3],
    // Déjà dépassée : la marge est négative.
    ['fnlt', '2027-02-02', -1],
    // « Exactement » un samedi : le vendredi, comme le recalcul la place.
    ['mfo', '2027-02-06', 2],
  ] as const)('%s le %s : %i jours', (type, date, days) => {
    const t = held({ type, date });
    expect([t.totalFloat, t.critical]).toEqual([days, days <= 0]);
  });
  it('les autres contraintes ne la réduisent pas', () => {
    const free = held(null).totalFloat;
    expect(free).toBe(22);
    for (const type of CONSTRAINT_TYPES.filter((c) => c === 'alap' || c === 'snet' || c === 'fnet')) expect(held({ type, date: type === 'alap' ? null : '2027-02-01' }).totalFloat).toBe(free);
  });
  it('la tâche attendue n’a pas plus de marge que ce que la contrainte de la suivante permet', () => {
    const tasks = [{ id: 'p', start: '2027-02-01', end: '2027-02-02' }, { id: 'a', start: '2027-02-03', end: '2027-02-03', constraint: { type: 'fnlt', date: '2027-02-03' } as TaskConstraint }, end];
    expect(float(tasks, 'p', [{ pred: 'p', succ: 'a' }]).totalFloat).toBe(0);
  });
});

describe('D-1238 : lien qui part du début d’une tâche découpée', () => {
  const tasks = [
    { id: 'parent', start: '2027-02-01', end: '2027-02-10' },
    { id: 'tot', start: '2027-02-01', end: '2027-02-02' },
    { id: 'tard', start: '2027-02-04', end: '2027-02-10' },
    { id: 'suite', start: '2027-02-01', end: '2027-02-12' },
  ];
  const parentOf = new Map([['parent', null], ['tot', 'parent'], ['tard', 'parent'], ['suite', null]]);
  const startOf = (id: string) => tasks.find((t) => t.id === id)?.start ?? null;
  it('porté par la sous-tâche qui commence la première, pour « début → début »', () => {
    const links = withParentLinks(parentOf, [{ pred: 'parent', succ: 'suite', type: 'ss' }], undefined, startOf);
    expect(links.filter((l) => l.inherited)).toEqual([{ pred: 'tot', succ: 'suite', type: 'ss', inherited: true }]);
    expect([float(tasks, 'tot', links).totalFloat, float(tasks, 'tard', links).totalFloat]).toEqual([0, 2]);
  });
  it('à égalité, chacune, sauf celle qui attend déjà la suite : pas de boucle inventée', () => {
    const same = tasks.map((t) => (t.id === 'tard' ? { ...t, start: '2027-02-01' } : t));
    const links = withParentLinks(parentOf, [{ pred: 'parent', succ: 'suite', type: 'ss' }, { pred: 'suite', succ: 'tard', type: 'ss' }], undefined, (id) => same.find((t) => t.id === id)?.start ?? null);
    expect(links.filter((l) => l.inherited).map((l) => l.pred)).toEqual(['tot']);
    expect(criticalPath({ tasks: same, links, calendar: week }).excludedTasks).toEqual([]);
  });
  it('sans les dates, il reste sur le parent (recalcul et gestes)', () => {
    expect(withParentLinks(parentOf, [{ pred: 'parent', succ: 'suite', type: 'ss' }]).filter((l) => l.inherited)).toEqual([]);
  });
});

describe('D-1238 : opportunité reliée à aucune tâche', () => {
  const run = (days: number, today = '2027-02-01', state: 'todo' | 'done' = 'todo') =>
    chanceOfEnd({ tasks: [{ id: 'a', start: '2027-02-01', end: '2027-02-26', milestone: false, calendar: null, state, progress: 0, spread: 'sure' }], links: [], risks: [{ id: 'o', chance: 0.9, days, taskIds: [] }], calendar: week, today })!;
  it('avance la fin aussi souvent que sa chance', () => {
    const r = run(-5);
    expect(new Set(r.ends)).toEqual(new Set(['2027-02-19', '2027-02-26']));
    expect(chanceBy(r, '2027-02-19')).toBeCloseTo(0.9, 1);
  });
  it('jamais avant aujourd’hui, ni avant une tâche terminée', () => {
    expect(run(-60, '2027-02-10').ends[0]).toBe('2027-02-10');
    expect(run(-60, '2027-02-10', 'done').ends[0]).toBe('2027-02-26');
  });
});
