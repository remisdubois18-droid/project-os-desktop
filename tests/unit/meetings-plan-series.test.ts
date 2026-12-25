/** Ordre du jour chronométré (D-565) et dates d'une série (D-566) : règles pures. */
import { describe, expect, it } from 'vitest';
import type { AgendaPoint } from '../../src/core/contracts/api/meetings';
import { agendaMinutesLine, agendaText, agendaTotals, minutesLabel, plannedStarts, pointClock, unhandledPoints } from '../../src/core/meetings/agenda-plan';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { patternDate, repeatWords, seriesDates, seriesWords } from '../../src/core/meetings/recurrence';

const point = (title: string, p: Partial<AgendaPoint> = {}): AgendaPoint => ({ id: title, meetingId: 'm', position: 1, title, itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '', ...p });
const hours = { start: '10:00', end: '11:00' };

describe('ordre du jour chronométré', () => {
  it('compte le temps prévu et le compare à la réunion', () => {
    const points = [point('A', { durationMin: 40 }), point('B', { durationMin: 30 }), point('C')];
    expect(agendaTotals(points, hours)).toEqual({ planned: 70, without: 1, meeting: 60, over: 10 });
    expect(agendaTotals(points, null)).toEqual({ planned: 70, without: 1, meeting: null, over: 0 });
  });
  it('ne donne une heure que tant que tout ce qui précède a une durée', () => {
    expect(plannedStarts([point('A', { durationMin: 15 }), point('B'), point('C', { durationMin: 5 })], hours)).toEqual(['10:00', '10:15', null]);
    expect(plannedStarts([point('A', { durationMin: 15 })], null)).toEqual([null]);
  });
  it('décompte, prévient puis dit le dépassement', () => {
    expect(pointClock(null, 90)).toEqual({ remaining: null, tone: 'none' });
    expect(pointClock(10, 0)).toEqual({ remaining: 600, tone: 'ok' });
    expect(pointClock(1, 0).tone).toBe('ok');
    expect(pointClock(10, 480)).toEqual({ remaining: 120, tone: 'soon' });
    expect(pointClock(10, 600)).toEqual({ remaining: 0, tone: 'soon' });
    expect(pointClock(10, 630)).toEqual({ remaining: -30, tone: 'over' });
  });
  it('sans rien de prévu, la ligne du compte rendu est celle d’avant', () => {
    expect(agendaMinutesLine(point('Budget'), 0)).toBe('1. Budget');
    expect(agendaMinutesLine(point('Budget', { durationMin: 90, purpose: 'decide', presenter: 'Camille', outcome: 'postponed' }), 1)).toBe('2. Budget (1 h 30, Décider, Camille) — point reporté');
    expect(minutesLabel(60)).toBe('1 h');
  });
  it('ne propose rien à reprendre si la séance n’a rien coché', () => {
    expect(unhandledPoints([point('A'), point('B')])).toEqual([]);
    expect(unhandledPoints([point('A', { outcome: 'done' }), point('B'), point('C', { outcome: 'postponed' })]).map((p) => p.id)).toEqual(['B', 'C']);
  });
  it('donne l’ordre du jour en texte, sans les notes', () => {
    const text = agendaText({ title: 'Comité', when: 'mardi 12 janvier', place: null, hours, points: [point('A', { durationMin: 15, notes: 'secret' }), point('B')] });
    expect(text).toBe('Ordre du jour : Comité\nmardi 12 janvier\n\n1. 10 h 00 A (15 min)\n2. 10 h 15 B\n\nDurée prévue : 15 min');
  });
});

describe('dates d’une série', () => {
  it('chaque semaine, tous les deux mois, dernier jour d’un mois court', () => {
    expect(seriesDates('2027-01-05', { unit: 'week', interval: 2, count: 3 })).toEqual(['2027-01-05', '2027-01-19', '2027-02-02']);
    expect(seriesDates('2027-01-31', { unit: 'month', interval: 1, count: 3 })).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(seriesDates('2026-11-30', { unit: 'month', interval: 3, count: 3 })).toEqual(['2026-11-30', '2027-02-28', '2027-05-30']);
  });
  it('deuxième mardi et dernier vendredi du mois', () => {
    expect(seriesDates('2027-01-12', { unit: 'month_weekday', interval: 1, count: 3 })).toEqual(['2027-01-12', '2027-02-09', '2027-03-09']);
    expect(seriesDates('2027-01-29', { unit: 'month_weekday', interval: 1, count: 3 })).toEqual(['2027-01-29', '2027-02-26', '2027-03-26']);
  });
  it('s’arrête à la dernière date, celle-ci comprise, et au plafond', () => {
    expect(seriesDates('2027-01-04', { unit: 'week', interval: 1, until: '2027-01-18' })).toEqual(['2027-01-04', '2027-01-11', '2027-01-18']);
    expect(seriesDates('2027-01-04', { unit: 'day', interval: 1, until: '2030-01-01' }, null, createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }))).toHaveLength(60);
    expect(seriesDates('2027-01-04', { unit: 'week', interval: 1, until: '2026-01-01' })).toEqual(['2027-01-04']);
  });
  it('se dit en mots', () => {
    // Série prolongée : la première date porte la règle, tant que la dernière réunion la suit.
    expect(seriesDates('2027-02-28', { unit: 'month', interval: 1, count: 3 }, '2027-01-31')).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
    expect(seriesDates('2027-02-26', { unit: 'month_weekday', interval: 1, count: 3 }, '2027-01-29')).toEqual(['2027-02-26', '2027-03-26', '2027-04-30']);
    expect(seriesDates('2027-02-27', { unit: 'month', interval: 2, count: 2 }, '2027-01-31')).toEqual(['2027-02-27', '2027-04-27']);
    expect(patternDate('2027-02-02', '2027-01-05', 'week')).toBe('2027-02-02');
    expect(repeatWords('2027-01-12', { unit: 'week', interval: 1 })).toBe('chaque semaine, le mardi');
    expect(repeatWords('2027-01-12', { unit: 'month_weekday', interval: 1 })).toBe('chaque mois, le deuxième mardi');
    expect(repeatWords('2027-01-29', { unit: 'month_weekday', interval: 2 })).toBe('tous les 2 mois, le dernier vendredi');
    expect(repeatWords('2027-02-01', { unit: 'month', interval: 1 })).toBe('chaque mois, le 1er');
    expect(seriesWords(['2027-01-05', '2027-01-12'])).toBe('2 réunions, du 05/01/2027 au 12/01/2027');
  });
});
