/**
 * Contraintes de date et date limite (D-555 ; UC-16, UC-21) — noyau : `task-constraint.ts`, recalcul, repoussement des suivantes, marge.
 * Valeurs comptées à la main. Calendrier lundi à vendredi ; janvier 2027 : lundi 4, 11, 18, 25.
 */
import { describe, expect, it } from 'vitest';
import { criticalPath } from '../../src/core/domain/critical-path';
import { reschedule, type RescheduleLink, type RescheduleTask } from '../../src/core/domain/reschedule';
import { planSuccessorShift } from '../../src/core/domain/successor-shift';
import { checkScheduling, constraintBreach, deadlineMissed, type ConstraintType } from '../../src/core/domain/task-constraint';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const task = (id: string, start: string, end: string, more: Partial<RescheduleTask> = {}): RescheduleTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...more });
const must = (type: ConstraintType, date: string | null = null) => ({ constraint: { type, date } });
const plan = (tasks: RescheduleTask[], links: RescheduleLink[] = [], more: { projectStart?: string; statusDate?: string } = {}) => {
  const p = reschedule({ tasks, links, calendar: week, ...more });
  if (p.status !== 'ok') throw new Error(p.status);
  return { ...p, at: (id: string) => p.moves.filter((m) => m.id === id).map((m) => `${m.start}/${m.end}`)[0] ?? 'inchangée' };
};
/** A du lundi 4 au vendredi 8 janvier, puis B. */
const A = task('A', '2027-01-04', '2027-01-08');
const AB: RescheduleLink[] = [{ pred: 'A', succ: 'B' }];

describe('règles d’une contrainte', () => {
  it('une date est demandée, sauf « le plus tard possible » ; bornes 2000 à 2999', () => {
    expect(checkScheduling({ constraint: { type: 'snet', date: null }, deadline: null })).toMatchObject({ ok: false, field: 'constraint' });
    expect(checkScheduling({ constraint: { type: 'alap', date: '2027-01-04' }, deadline: null })).toMatchObject({ ok: false, field: 'constraint' });
    expect(checkScheduling({ constraint: { type: 'mso', date: '2027-02-30' }, deadline: null })).toMatchObject({ ok: false, field: 'constraint' });
    expect(checkScheduling({ constraint: null, deadline: '1999-12-31' })).toMatchObject({ ok: false, field: 'deadline' });
    expect(checkScheduling({ constraint: { type: 'alap', date: null }, deadline: '2027-01-04' })).toEqual({ ok: true });
  });
  it('sens du manquement', () => {
    const s = { start: '2027-01-05', end: '2027-01-08' };
    const b = (type: ConstraintType, date: string) => constraintBreach({ type, date }, s, week);
    expect([b('snet', '2027-01-06'), b('snet', '2027-01-05'), b('fnet', '2027-01-11'), b('snlt', '2027-01-04'), b('fnlt', '2027-01-07'), b('fnlt', '2027-01-08')]).toEqual(['early', null, 'early', 'late', 'late', null]);
    expect([b('mso', '2027-01-04'), b('mso', '2027-01-06'), b('mfo', '2027-01-08')]).toEqual(['late', 'early', null]);
    expect([deadlineMissed('2027-01-07', s.end), deadlineMissed('2027-01-08', s.end), deadlineMissed(null, s.end)]).toEqual([true, false, false]);
  });
  it('« exactement » un jour chômé : le jour de travail où le recalcul la place tient la contrainte', () => {
    // Samedi 9 et dimanche 10 janvier 2027.
    const on = (type: ConstraintType, day: string, date: string) => constraintBreach({ type, date }, { start: day, end: day }, week);
    expect([on('mso', '2027-01-11', '2027-01-09'), on('mfo', '2027-01-08', '2027-01-10')]).toEqual([null, null]);
    expect([on('mso', '2027-01-12', '2027-01-09'), on('mfo', '2027-01-07', '2027-01-10')]).toEqual(['late', 'early']);
  });
});

describe('recalcul du planning', () => {
  it('« ne pas commencer avant » et « ne pas finir avant » : bornes de plus, avec les liens', () => {
    // B dure 2 jours ; ses liens demandent le 11, la contrainte le 14 (jeudi).
    expect(plan([A, task('B', '2027-01-11', '2027-01-12', must('snet', '2027-01-14'))], AB).at('B')).toBe('2027-01-14/2027-01-15');
    expect(plan([A, task('B', '2027-01-11', '2027-01-12', must('fnet', '2027-01-14'))], AB).at('B')).toBe('2027-01-13/2027-01-14');
    // Le lien demande plus tard que la contrainte : le lien décide.
    expect(plan([A, task('B', '2027-01-06', '2027-01-07', must('snet', '2027-01-06'))], AB).at('B')).toBe('2027-01-11/2027-01-12');
    // Sans lien ni autre borne : la contrainte seule place la tâche ; un samedi mène au lundi.
    expect(plan([task('B', '2027-01-04', '2027-01-05', must('snet', '2027-01-09'))]).at('B')).toBe('2027-01-11/2027-01-12');
  });
  it('« au plus tard » : tenue, et le conflit avec les liens est dit', () => {
    const late = plan([A, task('B', '2027-01-04', '2027-01-05', must('fnlt', '2027-01-08'))], AB);
    expect(late.at('B')).toBe('2027-01-07/2027-01-08');
    // Les liens demandent le lundi 11, la tâche commence le jeudi 7 : 2 jours de travail.
    expect(late.fixed).toEqual([{ id: 'B', reason: 'constraint', days: 2 }]);
    // Plafond respecté : rien ne change au calcul d'avant.
    const fine = plan([A, task('B', '2027-01-04', '2027-01-05', must('snlt', '2027-01-12'))], AB);
    expect([fine.at('B'), fine.fixed.length]).toEqual(['2027-01-11/2027-01-12', 0]);
    // Seule, une tâche écrite trop tard revient au plafond ; déjà avant, elle ne bouge pas.
    expect(plan([task('B', '2027-01-18', '2027-01-19', must('snlt', '2027-01-09'))]).at('B')).toBe('2027-01-08/2027-01-11');
    expect(plan([task('B', '2027-01-04', '2027-01-05', must('snlt', '2027-01-09'))]).at('B')).toBe('inchangée');
  });
  it('« exactement » : la date gagne sur les liens et sur « seulement repousser »', () => {
    expect(plan([A, task('B', '2027-01-11', '2027-01-12', { ...must('mso', '2027-01-20'), notBefore: '2027-01-11' })], AB).at('B')).toBe('2027-01-20/2027-01-21');
    expect(plan([A, task('B', '2027-01-18', '2027-01-19', { ...must('mfo', '2027-01-13'), notBefore: '2027-01-18' })], AB).at('B')).toBe('2027-01-12/2027-01-13');
    const clash = plan([A, task('B', '2027-01-11', '2027-01-12', must('mso', '2027-01-06')), task('C', '2027-01-04', '2027-01-04')], [...AB, { pred: 'B', succ: 'C' }]);
    expect([clash.at('B'), clash.at('C')]).toEqual(['2027-01-06/2027-01-07', '2027-01-08/2027-01-08']);
    expect(clash.fixed).toEqual([{ id: 'B', reason: 'constraint', days: 3 }]);
  });
  it('« le plus tard possible » : juste avant la suivante, sinon à la fin du planning, jamais après la date limite', () => {
    // A (5 j) → C le lundi 18 ; B (2 j) sans prédécesseur précède aussi C.
    const C = task('C', '2027-01-18', '2027-01-20', { notBefore: '2027-01-18' });
    const p = plan([task('B', '2027-01-04', '2027-01-05', must('alap')), C], [{ pred: 'B', succ: 'C' }]);
    expect([p.at('B'), p.at('C'), p.finishAfter]).toEqual(['2027-01-14/2027-01-15', 'inchangée', '2027-01-20']);
    expect(plan([task('B', '2027-01-04', '2027-01-05', must('alap')), C]).at('B')).toBe('2027-01-19/2027-01-20');
    expect(plan([task('B', '2027-01-04', '2027-01-05', { ...must('alap'), deadline: '2027-01-13' }), C]).at('B')).toBe('2027-01-12/2027-01-13');
  });
  it('« le plus tard possible » dont la date limite est déjà dépassée : jamais reculée davantage', () => {
    const C = task('C', '2027-01-18', '2027-01-20', { notBefore: '2027-01-18' });
    expect(plan([task('B', '2027-01-06', '2027-01-07', { ...must('alap'), deadline: '2027-01-05' }), C]).at('B')).toBe('inchangée');
  });
  it('deux « le plus tard possible » à la suite, et sous un parent qui a une suite', () => {
    const C = task('C', '2027-01-18', '2027-01-20', { notBefore: '2027-01-18' });
    const chain = plan([task('A', '2027-01-04', '2027-01-04', must('alap')), task('B', '2027-01-05', '2027-01-06', must('alap')), C], [...AB, { pred: 'B', succ: 'C' }]);
    expect([chain.at('A'), chain.at('B')]).toEqual(['2027-01-13/2027-01-13', '2027-01-14/2027-01-15']);
    const tree = plan(
      [task('P', '2027-01-04', '2027-01-05', { hasChildren: true }), task('B', '2027-01-04', '2027-01-05', { ...must('alap'), parentId: 'P' }), C],
      [{ pred: 'P', succ: 'C' }],
    );
    expect(tree.at('B')).toBe('2027-01-14/2027-01-15');
  });
  it('sans effet sur une tâche commencée ou finie', () => {
    for (const more of [{ category: 'active' as const }, { category: 'done' as const }, { actualStart: '2027-01-04' }, { locked: true }])
      for (const c of [must('mso', '2027-01-20'), must('fnlt', '2027-01-04'), must('alap')]) expect(plan([task('B', '2027-01-04', '2027-01-05', { ...c, ...more }), task('Z', '2027-02-01', '2027-02-02')]).moves).toEqual([]);
  });
  it('sans contrainte, le recalcul est celui d’avant ; rejoué, il ne bouge plus rien', () => {
    const tasks = [A, task('B', '2027-01-04', '2027-01-05', must('snet', '2027-01-13')), task('C', '2027-01-04', '2027-01-05', must('alap')), task('D', '2027-01-25', '2027-01-26', { notBefore: '2027-01-25' })];
    const links = [...AB, { pred: 'B', succ: 'C' }, { pred: 'C', succ: 'D' }];
    const once = plan(tasks, links);
    expect(once.at('C')).toBe('2027-01-21/2027-01-22');
    const again = tasks.map((t) => ({ ...t, ...(once.moves.find((m) => m.id === t.id) ? { start: once.moves.find((m) => m.id === t.id)!.start, end: once.moves.find((m) => m.id === t.id)!.end } : {}) }));
    expect(plan(again, links).moves).toEqual([]);
  });
});

describe('gestes du Gantt et marge', () => {
  it('une suivante n’est pas repoussée au-delà de sa contrainte', () => {
    const tasks = [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-11', '2027-01-12', must('fnlt', '2027-01-13'))];
    const push = (end: string) => planSuccessorShift({ moved: { id: 'A', start: '2027-01-04', end }, tasks, links: AB, calendar: week });
    expect(push('2027-01-11')).toMatchObject({ status: 'ok', shifts: [{ id: 'B', start: '2027-01-12', end: '2027-01-13' }], kept: [] });
    expect(push('2027-01-13')).toMatchObject({ status: 'ok', shifts: [], kept: [{ id: 'B', reason: 'constraint' }] });
  });
  it('la date limite borne la marge ; dépassée, la marge est négative', () => {
    const floatOf = (deadline: string | null) =>
      criticalPath({ tasks: [{ id: 'A', start: '2027-01-04', end: '2027-01-05', deadline }, { id: 'Z', start: '2027-01-14', end: '2027-01-15' }], links: [], calendar: week }).tasks.find((t) => t.id === 'A')!.totalFloat;
    expect([floatOf(null), floatOf('2027-01-07'), floatOf('2027-01-04')]).toEqual([8, 2, -1]);
  });
});
