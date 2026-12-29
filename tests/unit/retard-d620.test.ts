/** D-620 : un retard se compte en jours de travail ou en jours du calendrier, au choix de la personne. */
import { describe, expect, it } from 'vitest';
import type { WorkcalState } from '../../src/core/contracts/api/workcal';
import { calendarLate, lateBy, lateShort, lateText } from '../../src/core/domain/late-days';
import { relayDueText } from '../../src/core/domain/relay-text';
import { goalStatus } from '../../src/core/portfolio/goals';
import { lineDueLabel } from '../../src/core/reminders/due-label';
import { lateCounterFrom } from '../../src/core/reminders/late';
import { documentFitsScope, lateUnitOf, LateCountSchema, UiDocumentSchema, uiScopeSchema } from '../../src/core/ui/layout';

// Juin 2026, sans jour férié entre le vendredi 5 et le lundi 15.
const FRIDAY = '2026-06-05';
const SUNDAY = '2026-06-07';
const MONDAY = '2026-06-08';
const STATE = { team: { source: 'default', rhythm: null, closed: [], holidays: null }, people: [] } as unknown as WorkcalState;

describe('compte d’un retard', () => {
  const work = lateCounterFrom('work', STATE, MONDAY);

  it('jours de travail : le week-end ne compte pas, et aucun nombre n’est dit tant qu’aucun jour travaillé n’est passé', () => {
    expect(work(FRIDAY, MONDAY)).toEqual({ days: 1, unit: 'work' });
    expect(lateText(work(FRIDAY, MONDAY))).toBe('1 jour de travail de retard');
    expect(work(FRIDAY, SUNDAY)).toEqual({ days: 0, unit: 'work' });
    expect(lateText(work(FRIDAY, SUNDAY))).toBe('En retard');
    expect(lateBy('Fin dépassée', work(FRIDAY, SUNDAY))).toBe('Fin dépassée');
  });

  it('jours du calendrier : tous les jours comptent', () => {
    const calendar = lateCounterFrom('calendar', STATE, MONDAY);
    expect(lateText(calendar(FRIDAY, MONDAY))).toBe('3 jours de retard');
    // D-647 : la forme courte des cartes et du calendrier garde le même compte.
    expect(lateShort(calendar(FRIDAY, MONDAY))).toEqual({ days: '3 j', word: 'de retard' });
    expect(lateBy('En retard', calendar(FRIDAY, '2026-06-06'))).toBe('En retard de 1 jour');
  });

  it('jours de travail non lus, ou date hors du calendrier : jours du calendrier, et l’unité le dit', () => {
    expect(lateCounterFrom('work', null, MONDAY)(FRIDAY, MONDAY)).toEqual({ days: 3, unit: 'calendar' });
    expect(work('1999-12-31', '2000-01-03')).toEqual({ days: 3, unit: 'calendar' });
    expect(work('', MONDAY)).toEqual({ days: 0, unit: 'calendar' });
  });

  it('à l’heure : aucun retard', () => {
    for (const count of [work, calendarLate]) expect(count(MONDAY, MONDAY).days + count('2026-06-09', MONDAY).days).toBe(0);
  });

  it('projet emprunté dont la copie des jours est illisible : jours du calendrier pour lui seul', () => {
    const state = { ...STATE, carried: [{ projectId: 'p1', unreadable: true, calendar: null }] } as unknown as WorkcalState;
    const count = lateCounterFrom('work', state, MONDAY);
    expect(count(FRIDAY, MONDAY, null, 'p1').unit).toBe('calendar');
    expect(count(FRIDAY, MONDAY, null, 'p2')).toEqual({ days: 1, unit: 'work' });
  });
});

describe('mêmes mots partout', () => {
  const line = { days: -3, work: { late: true, count: 1, after: 0, off: false, next: false, tomorrow: false } };

  it('rappels : le retard suit le choix, les jours qui restent sont toujours en jours de travail', () => {
    expect(lineDueLabel(line)).toBe('en retard de 1 jour de travail');
    expect(lineDueLabel(line, 'calendar')).toBe('en retard de 3 jours');
    const next = { days: 4, work: { late: false, count: 3, after: 2, off: false, next: false, tomorrow: false } };
    expect(lineDueLabel(next, 'calendar')).toBe('dans 2 jours de travail');
  });

  it('prêt d’un projet et objectif d’un programme', () => {
    const relay = { until: FRIDAY, due: { state: 'overdue' as const, text: 'En retard de 1 jour de travail' } };
    expect(relayDueText(relay, MONDAY, 'work')).toBe('En retard de 1 jour de travail');
    expect(relayDueText(relay, MONDAY, 'calendar')).toBe('En retard de 3 jours');
    const goal = { kind: 'number' as const, start: 0, target: 10, startsOn: null, dueOn: FRIDAY, measures: [], owner: '' };
    expect(goalStatus(goal, MONDAY, lateCounterFrom('work', STATE, MONDAY)).label).toBe('En retard de 1 jour de travail');
    expect(goalStatus(goal, MONDAY).label).toBe('En retard de 3 jours');
  });
});

describe('réglage gardé', () => {
  const doc = { format: 'project-os/ui-late' as const, version: 1 as const, unit: 'calendar' as const };

  it('sa portée n’accepte que lui, et sans choix les jours de travail comptent', () => {
    expect(uiScopeSchema.safeParse('late').success).toBe(true);
    expect(UiDocumentSchema.parse(doc)).toEqual(doc);
    expect(documentFitsScope('late', doc)).toBe(true);
    expect(documentFitsScope('home', doc)).toBe(false);
    expect(LateCountSchema.safeParse({ ...doc, unit: 'heures' }).success).toBe(false);
    expect(lateUnitOf([{ scope: 'late', data: doc }])).toBe('calendar');
    expect(lateUnitOf([])).toBe('work');
    expect(lateUnitOf([{ scope: 'late', data: { ...doc, unit: 'heures' } }])).toBe('work');
  });
});
