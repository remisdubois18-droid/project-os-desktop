/** D-1060, D-1061 — un objectif avance avec ses projets par la règle du programme ; les gains s'additionnent, chacun dans son unité. */
import { describe, expect, it } from 'vitest';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { PortfolioProgram } from '../../src/core/contracts/api/portfolio-demand';
import { portfolioGoalParams, type PortfolioGoal } from '../../src/core/contracts/api/portfolio-goals';
import { gainSentence, goalGain, goalStatus, programFigures, withProjectProgress } from '../../src/core/portfolio/goals';

const TODAY = '2031-07-02';
const goal = (over: Partial<PortfolioGoal> = {}): PortfolioGoal => ({
  id: 'g', programId: 'p', title: 'Guichet en ligne', owner: '', kind: 'number', source: 'projects', unit: '%', start: 0, target: 100, startsOn: null, dueOn: null, projectIds: ['a', 'b'], measures: [], gainPlanned: null, gainUnit: '€', gains: [], archivedAt: null, updatedAt: '', updatedBy: '', rev: 1, ...over,
});
const row = (projectId: string, done: number, counted: number, status = 'active') => ({ projectId, name: projectId, status, program: { id: 'p', name: 'P' }, progress: { applicable: true, value: { done, counted } }, blocked: { applicable: false }, overdue: { applicable: false }, budget: { applicable: false }, pendingDecisions: { applicable: false }, dependencyConflicts: 0 }) as unknown as PortfolioProjectRow;
const shown = (g: PortfolioGoal, rows: PortfolioProjectRow[]) => withProjectProgress([g], rows, TODAY)[0]!;
const gain = (on: string, amount: number) => ({ on, amount, note: '' });

describe('objectif qui suit ses projets (D-1060)', () => {
  it('part des éléments terminés, tous projets cités réunis, clôturés compris ; un projet non cité ne compte pas', () => {
    const g = shown(goal(), [row('a', 3, 10), row('b', 10, 10, 'closed'), row('c', 0, 100)]);
    expect(g.measures).toEqual([{ on: TODAY, value: 65, note: '' }]);
    expect(goalStatus(g, TODAY)).toMatchObject({ progress: 0.65, label: 'En cours' });
  });
  it('« 100 % » veut dire fini ; rien à compter ne vaut pas zéro ; un objectif mesuré à la main ne change pas', () => {
    expect(shown(goal(), [row('a', 999, 1000)]).measures[0]!.value).toBe(99);
    expect(goalStatus(shown(goal(), [row('a', 4, 4)]), TODAY).state).toBe('reached');
    expect(shown(goal(), [row('a', 0, 0)]).measures).toEqual([]);
    expect(shown(goal(), []).measures).toEqual([]);
    const typed = goal({ source: 'measures', measures: [{ on: '2031-01-01', value: 12, note: 'x' }] });
    expect(shown(typed, [row('a', 1, 2)])).toBe(typed);
  });
  it('sans projet, l’enregistrement est refusé ; les valeurs de départ et d’arrivée ne le bloquent pas', () => {
    const { id: _i, measures: _m, gains: _g, archivedAt: _a, updatedAt: _u, updatedBy: _b, rev: _r, ...fields } = goal({ start: 0, target: 0, projectIds: [] });
    const read = (f: object) => portfolioGoalParams['portfolio.saveGoal'].safeParse(f);
    expect(read(fields).error!.issues.map((x) => x.path[0])).toEqual(['projectIds']);
    expect(read({ ...fields, projectIds: ['a'] }).success).toBe(true);
    expect(read({ ...fields, projectIds: ['a'], gainPlanned: -1 }).success).toBe(false);
  });
});

describe('gain (D-1061)', () => {
  it('s’additionne jusqu’à aujourd’hui ; rien de noté se dit ; ni prévu ni noté : rien', () => {
    expect(goalGain(goal(), TODAY)).toBeNull();
    expect(gainSentence(goalGain(goal({ gainPlanned: 40000 }), TODAY)!, '€')).toMatch(/^40\s000 € prévus, rien de noté$/);
    const g = goal({ gainPlanned: 40000, gains: [gain('2031-03-01', 5000.1), gain('2031-06-01', 7000.2), gain('2031-12-01', 9999)] });
    expect(goalGain(g, TODAY)).toEqual({ planned: 40000, obtained: 12000.3 });
    expect(gainSentence(goalGain(goal({ gains: [gain('2031-03-01', 35)] }), TODAY)!, 'heures par mois')).toBe('35 heures par mois obtenus');
  });
  it('programme : la devise du programme seulement, les autres unités sont dites', () => {
    const p = { id: 'p', name: 'P', currency: '€', envelope: null, endsOn: null } as unknown as PortfolioProgram;
    const f = programFigures(p, [], [goal({ gainPlanned: 100, gains: [gain('2031-03-01', 30)] }), goal({ id: 'h', gainPlanned: 50 }), goal({ id: 'i', gainPlanned: 12, gainUnit: 'heures' }), goal({ id: 'j', gainPlanned: 900, archivedAt: 'x' })], TODAY);
    expect(f.gain).toEqual({ planned: 150, obtained: 30 });
    expect(f.notes).toEqual(['1 gain hors du total : l’unité n’est pas €.']);
    expect(programFigures(p, [], [goal()], TODAY).gain).toBeNull();
    const mixed = programFigures(p, [], [goal({ gainPlanned: 100 }), goal({ id: 'h', gains: [gain('2031-03-01', 50)] })], TODAY);
    expect([mixed.gain, mixed.notes]).toEqual([{ planned: 100, obtained: 50 }, ['Dont 50 € obtenus sans gain prévu.']]);
  });
});
