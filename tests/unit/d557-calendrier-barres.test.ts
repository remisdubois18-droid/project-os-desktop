/** Calendrier (D-557, UC-16) : lignes des barres de plusieurs jours, jours non travaillés, fériés et absences. */
import { describe, expect, it } from 'vitest';
import { dayLanes, weekLanes } from '../../src/core/domain/calendar-spans';
import { weekOf } from '../../src/core/domain/calendar-weeks';
import { dayMark } from '../../src/core/domain/day-marks';
import { calendarFor, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';

const days = weekOf('2029-03-07').days; // lundi 5 au dimanche 11 mars 2029

describe('barres sur plusieurs jours', () => {
  it('garde la même ligne toute la semaine, réemploie une ligne libérée, écarte les éléments d’un jour', () => {
    const items = [
      { id: 'court', start: '2029-03-05', end: '2029-03-06' },
      { id: 'long', start: '2029-02-20', end: '2029-03-20' },
      { id: 'suite', start: '2029-03-07', end: '2029-03-09' },
      { id: 'jour', start: '2029-03-08', end: '2029-03-08' },
      { id: 'ailleurs', start: '2029-03-12', end: '2029-03-14' },
    ];
    const lanes = weekLanes(days, items, 3);
    expect(Object.fromEntries(lanes.laneOf)).toEqual({ long: 0, court: 1, suite: 1 });
    expect(lanes.hidden.size).toBe(0);
    expect(dayLanes('2029-03-06', items, lanes).map((x) => x?.id)).toEqual(['long', 'court']);
    expect(dayLanes('2029-03-10', items, lanes).map((x) => x?.id)).toEqual(['long']);
  });
  it('laisse une ligne vide au-dessus d’une barre plus basse, et compte ce qui ne tient pas', () => {
    const items = [
      { id: 'a', start: '2029-03-05', end: '2029-03-06' },
      { id: 'b', start: '2029-03-06', end: '2029-03-09' },
      { id: 'c', start: '2029-03-06', end: '2029-03-08' },
    ];
    const lanes = weekLanes(days, items, 2);
    expect(dayLanes('2029-03-08', items, lanes)).toEqual([null, items[1]]);
    expect([...lanes.hidden]).toEqual(['c']);
  });
});

describe('jours à montrer autrement', () => {
  const calendars: WorkcalCalendars = {
    team: null,
    project: null,
    people: [
      { name: 'Nadia Benali', off: [{ from: '2029-03-07', to: '2029-03-09', part: 'day' }] },
      { name: 'Julien Morel', off: [{ from: '2029-03-07', to: '2029-03-07', part: 'am' }] },
      { name: 'Hors projet', off: [{ from: '2029-03-07', to: '2029-03-07', part: 'day' }] },
    ].map((p) => ({ account: null, rhythm: null, rhythms: [], worked: [], ...p })) as unknown as WorkcalCalendars['people'],
  };
  const team = calendarFor(null, calendars);
  const people = new Set(['Nadia Benali', 'Julien Morel']);
  it('nomme un jour férié, pas un samedi, pas un férié d’Alsace-Moselle non choisi', () => {
    expect(dayMark('2029-12-25', team, calendars, people)).toMatchObject({ off: 'full', holiday: 'Noël' });
    expect(dayMark('2029-03-10', team, calendars, people)).toEqual({ off: 'full', holiday: null, absent: [] });
    expect(dayMark('2029-12-26', team, calendars, people)).toMatchObject({ off: null, holiday: null });
  });
  it('dit qui est absent parmi les responsables du projet, la journée d’abord ; rien un jour chômé par tous', () => {
    expect(dayMark('2029-03-07', team, calendars, people).absent).toEqual([
      { name: 'Nadia Benali', part: false },
      { name: 'Julien Morel', part: true },
    ]);
    expect(dayMark('2029-03-06', team, calendars, people).absent).toEqual([]);
    // Un jour travaillé par exception au milieu d'une absence : la personne est là.
    const back = { ...calendars, people: calendars.people.map((p) => ({ ...p, worked: [{ from: '2029-03-07', to: '2029-03-07', part: 'day' as const }] })) };
    expect(dayMark('2029-03-07', team, back, people).absent.map((a) => a.name)).not.toContain('Nadia Benali');
  });
});
