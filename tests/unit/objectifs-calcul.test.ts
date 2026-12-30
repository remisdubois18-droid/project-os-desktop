/** D-578 — état d'un objectif d'après ses mesures, sa cible et le temps passé ; chiffres d'un programme sans rien compter pour zéro. */
import { describe, expect, it } from 'vitest';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { PortfolioProgram } from '../../src/core/contracts/api/portfolio-demand';
import { portfolioGoalParams, type PortfolioGoal } from '../../src/core/contracts/api/portfolio-goals';
import { goalStatus, goalValue, programFigures, sortGoals } from '../../src/core/portfolio/goals';

const TODAY = '2031-07-02';
const goal = (over: Partial<PortfolioGoal> = {}): PortfolioGoal => ({
  id: 'g', programId: 'p', title: 'Dossiers en ligne', owner: '', kind: 'number', unit: '%', start: 20, target: 80, startsOn: '2031-01-01', dueOn: '2031-12-31', projectIds: [], measures: [], source: 'measures', gainPlanned: null, gainUnit: '€', gains: [], archivedAt: null, updatedAt: '', updatedBy: '', rev: 1, ...over,
});
const m = (on: string, value: number) => ({ on, value, note: '' });

describe('état d’un objectif', () => {
  it('sans mesure, à surveiller, dans les temps, atteint', () => {
    const state = (measures: PortfolioGoal['measures']) => [goalStatus(goal({ measures }), TODAY).state, goalStatus(goal({ measures }), TODAY).progress];
    expect(state([])).toEqual(['unmeasured', null]);
    expect(state([m('2031-06-01', 35)])).toEqual(['behind', 0.25]);
    expect(state([m('2031-06-01', 50)])).toEqual(['ontrack', 0.5]);
    expect(state([m('2031-06-01', 90)])).toEqual(['reached', 1]);
  });
  it('la dernière mesure fait foi : une valeur redescendue n’est plus atteinte ; une mesure future n’est pas lue', () => {
    expect(goalStatus(goal({ measures: [m('2031-05-01', 80), m('2031-06-01', 60)] }), TODAY).state).toBe('ontrack');
    expect(goalStatus(goal({ measures: [m('2031-06-01', 50), m('2031-08-01', 80)] }), TODAY).last!.value).toBe(50);
  });
  it('cible plus basse que le départ : faire baisser un délai', () => {
    const g = goal({ unit: 'jours', start: 30, target: 10, measures: [m('2031-06-01', 15)] });
    expect(goalStatus(g, TODAY)).toMatchObject({ state: 'ontrack', progress: 0.75 });
    expect(goalStatus({ ...g, measures: [m('2031-06-01', 40)] }, TODAY)).toMatchObject({ state: 'behind', progress: 0 });
  });
  it('échéance passée : en retard, en jours ; atteint reste atteint ; le jour même n’est pas un retard', () => {
    expect(goalStatus(goal({ dueOn: '2031-06-30' }), TODAY)).toMatchObject({ state: 'late', label: 'En retard de 2 jours', lateDays: 2 });
    expect(goalStatus(goal({ dueOn: '2031-06-30', measures: [m('2031-07-01', 80)] }), TODAY)).toMatchObject({ state: 'reached', lateDays: 0 });
    expect(goalStatus(goal({ dueOn: TODAY }), TODAY).state).toBe('unmeasured');
  });
  it('« dans les temps » seulement après comparaison ; atteint tel que la valeur s’écrit', () => {
    const label = (o: Partial<PortfolioGoal>) => goalStatus(goal({ measures: [m('2031-06-01', 60)], ...o }), TODAY).label;
    expect([label({}), label({ startsOn: null }), label({ dueOn: null }), label({ kind: 'fact', measures: [m('2031-06-01', 0)] })]).toEqual(['Dans les temps', 'En cours', 'En cours', 'En cours']);
    expect(goalStatus(goal({ measures: [m('2031-06-01', 79.999)] }), TODAY).state).toBe('reached');
  });
  it('un fait se constate par oui ou non', () => {
    const g = goal({ kind: 'fact', unit: '', start: 0, target: 1, measures: [m('2031-06-01', 0)] });
    expect([goalStatus(g, TODAY).state, goalValue(g, 0), goalValue(g, 1), goalValue(goal(), 62.5)]).toEqual(['ontrack', 'Non', 'Oui', '62,5 %']);
  });
  it('le plus pressant en tête ; refus en français', () => {
    const list = [goal({ id: 'ok', measures: [m('2031-06-01', 80)] }), goal({ id: 'late', dueOn: '2031-01-31' }), goal({ id: 'low', measures: [m('2031-06-01', 21)] })];
    expect(sortGoals(list, TODAY).map((g) => g.id)).toEqual(['late', 'low', 'ok']);
    const { id: _i, measures: _m, archivedAt: _a, updatedAt: _u, updatedBy: _b, rev: _r, programId: _p, gains: _g, ...fields } = goal({ start: 5, target: 5, dueOn: '2030-01-01' });
    expect(portfolioGoalParams['portfolio.saveGoal'].safeParse({ ...fields, programId: null }).error!.issues.map((x) => x.message)).toEqual(['La valeur à atteindre doit différer de la valeur de départ.', 'L’échéance vient avant le début.']);
  });
});

describe('chiffres d’un programme', () => {
  const program: PortfolioProgram = { id: 'p', name: 'P', description: '', sponsor: '', owner: '', startsOn: null, endsOn: '2031-06-30', envelope: 1000, currency: '€', rev: 1, archivedAt: null, projectIds: [], createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' };
  const na = { applicable: false, reason: '' } as const;
  const row = (id: string, budget: Record<string, unknown> | null, status = 'active', programId = 'p') =>
    ({ projectId: id, name: id, status, program: { id: programId, name: 'P' }, direction: null, progress: { applicable: true, value: { done: 1, counted: 4 } }, overdue: na, blocked: na, pendingDecisions: na, dependencyConflicts: 0, budget: budget ? { applicable: true, value: budget } : na }) as unknown as PortfolioProjectRow;
  const money = (planned: number, actual: number | null, currency = '€') => ({ currency, planned, committed: 0, actual: actual ?? 0, entered: actual === null ? ['planned'] : ['planned', 'actual'] });

  it('somme dans la devise du programme, projet clôturé compris ; ce qui manque est dit', () => {
    const f = programFigures(program, [row('a', money(600, 700.1)), row('b', money(500.2, null), 'closed'), row('c', money(9000, null, 'USD')), row('d', null), row('x', money(1, 1), 'active', 'autre')], [goal(), goal({ id: 'h', measures: [m('2031-06-01', 80)] }), goal({ id: 'i', archivedAt: 'x' })], TODAY);
    expect([f.planned, f.committed, f.actual, f.over]).toEqual([1100.2, null, 700.1, 100.2]);
    expect(f.notes.map((n) => n.replace(/\s/g, ' '))).toEqual(['1 projet compté à part, en USD : prévu 9 000,00 USD.', '1 projet sans budget saisi.']);
    expect([f.totals.projectIds.length, f.totals.ratio, f.lateDays]).toEqual([4, 0.25, 2]);
    expect(f.goals).toEqual({ total: 2, reached: 1, late: 0, behind: 0 });
  });
  // AR-04, D-1220 : un seul projet dans la devise exacte du programme cachait tous les autres.
  it('HT et TTC : la base la plus répandue compte, le reste est chiffré à part, et l’enveloppe se juge sur les deux', () => {
    const notes = (f: ReturnType<typeof programFigures>) => f.notes.map((n) => n.replace(/\s/g, ' '));
    const ht = ['b', 'c', 'd'].map((id) => row(id, money(400, null, '€ HT')));
    const mixed = programFigures(program, [row('a', money(50, 10)), ...ht], [], TODAY);
    expect(mixed).toMatchObject({ planned: 1200, currency: '€ HT', over: 200, overCurrency: '€ HT' });
    expect(notes(mixed)).toEqual(['1 projet compté à part, en € : prévu 50,00 €, payé 10,00 €.']);
    // Le dépassement vient d'un projet à part : il alerte quand même.
    const aside = programFigures(program, [row('a', money(100, null, '€ HT')), row('b', money(100, null, '€ HT')), row('c', money(1500, null, '€ TTC'))], [], TODAY);
    expect(aside).toMatchObject({ planned: 200, currency: '€ HT', over: 500, overCurrency: '€ TTC' });
    // Aucune base ne dépasse seule, mais ensemble on ne peut pas le savoir.
    const doubt = programFigures(program, [row('a', money(600, null, '€ HT')), row('b', money(600, null, '€ TTC'))], [], TODAY);
    expect(doubt.over).toBeNull();
    expect(notes(doubt)[1]).toContain('l’enveloppe est peut-être dépassée');
    // Un programme qui dit lui-même sa base la garde ; une autre monnaie n'est jamais comparée à l'enveloppe.
    expect(programFigures({ ...program, currency: '€ TTC' }, [...ht, row('t', money(10, null, '€ TTC'))], [], TODAY)).toMatchObject({ planned: 10, currency: '€ TTC', over: 200, overCurrency: '€ HT' });
    expect(programFigures(program, [row('a', money(10, null)), row('u', money(9000, null, 'USD'))], [], TODAY).over).toBeNull();
  });
  it('un centime d’arrondi de la TVA ne dépasse pas l’enveloppe', () => {
    const over = (planned: number, converted?: number) => programFigures(program, [row('a', { ...money(planned, null, '€ HT'), ...(converted ? { converted: { planned: converted } } : {}) })], [], TODAY).over;
    expect([over(1000.01), over(1000.01, 2), over(1000.02, 2)]).toEqual([0.01, null, 0.02]);
  });
  it('projet clôturé : la synthèse rend ses alertes sans objet, son avancement compte encore', () => {
    const late = (id: string, status: string) => ({ ...row(id, null, status), ...(status === 'active' ? { overdue: { applicable: true, value: [{}, {}] }, blocked: { applicable: true, value: [{}] } } : {}) }) as unknown as PortfolioProjectRow;
    expect(programFigures(program, [late('a', 'active'), late('b', 'closed'), late('c', 'archived')], [], TODAY).totals).toMatchObject({ overdue: 2, blocked: 1, counted: 12 });
  });
  it('programme sans projet, ou dont tous les projets sont clôturés : ni montant, ni retard', () => {
    expect(programFigures(program, [], [], TODAY)).toMatchObject({ planned: null, over: null, lateDays: 0, notes: [], totals: { projectIds: [], ratio: null } });
    expect(programFigures(program, [row('b', null, 'closed')], [], TODAY).lateDays).toBe(0);
  });
});
