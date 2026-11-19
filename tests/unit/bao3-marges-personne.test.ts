/**
 * BAO-3, relance 1 — marges au calendrier de la **personne en charge** de chaque tâche (réponse du propriétaire du 2026-11-18, D-256 : « Ceux de la
 * personne en charge il faut que sa reste le plus près de la réalité »). Rouges d'abord.
 *
 * Règle essayée : chaque tâche porte son calendrier (`calendar`, repli sur celui de l'équipe) ; le passage arrière se fait en dates : fin au plus tard =
 * le dernier jour de travail **de la tâche** au plus tard à la fin du projet et avant le début au plus tard de chaque successeur (le jour même pour un
 * jalon) ; début au plus tard = durée − 1 jours de travail **de la tâche** en arrière ; marges par `workdayGap` sur le calendrier de la tâche ; retard
 * sur une dépendance compté sur le calendrier du prédécesseur.
 *
 * Valeurs attendues comptées **à la main** (lundi 13 octobre 2031). Équipe : lundi à vendredi. Paule : mercredi chômé. Quentin : vendredi chômé.
 */
import { describe, expect, it } from 'vitest';
import type { WorkcalRhythm } from '../../src/core/contracts/api/workcal';
import { criticalPath, type CriticalPathResult, type ScheduledTask } from '../../src/core/domain/critical-path';
import { calendarFor, type PersonCalendarData, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { rowDaysOf } from '../../src/renderer/features/projects/gantt/gantt-row-days';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const paule = createWorkCalendar({ weekdays: [1, 2, 4, 5] });
const quentin = createWorkCalendar({ weekdays: [1, 2, 3, 4] });

function byId(r: CriticalPathResult, id: string): ScheduledTask {
  const found = r.tasks.find((x) => x.id === id);
  if (!found) throw new Error(`tâche ${id} absente du résultat`);
  return found;
}

const teamData: TeamCalendarData = { rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };
const person = (name: string, extra: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, account: null, rhythm: null, rhythms: [], off: [], worked: [], ...extra });
const week = (days: number[]): WorkcalRhythm => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });

describe('marges au calendrier de chaque tâche', () => {
  it('personne au mercredi chômé : sa marge compte ses jours, pas ceux de l’équipe', () => {
    // A (équipe) 13-17 fixe la fin du projet au vendredi 17. B (Paule) lundi 13 - mardi 14.
    // Paule : ]14, 17] = jeudi 16, vendredi 17 → 2 (l'équipe en compterait 3). Fin au plus tard 17, début au plus tard : 1 jour de Paule avant → jeudi 16.
    const r = criticalPath({ calendar: team, tasks: [{ id: 'A', start: '2031-10-13', end: '2031-10-17' }, { id: 'B', start: '2031-10-13', end: '2031-10-14', calendar: paule }], links: [] });
    expect(byId(r, 'B')).toEqual({ id: 'B', duration: 2, earlyStart: '2031-10-13', earlyFinish: '2031-10-14', lateStart: '2031-10-16', lateFinish: '2031-10-17', totalFloat: 2, freeFloat: 2, critical: false });
    expect(byId(r, 'A')).toMatchObject({ totalFloat: 0, critical: true });
    // Même tâche au calendrier de l'équipe : 3.
    const t = criticalPath({ calendar: team, tasks: [{ id: 'A', start: '2031-10-13', end: '2031-10-17' }, { id: 'B', start: '2031-10-13', end: '2031-10-14' }], links: [] });
    expect(byId(t, 'B')).toMatchObject({ totalFloat: 3, lateStart: '2031-10-16' });
  });

  it('chaîne entre deux personnes de rythmes différents', () => {
    // A (Paule) 13-14 → B (Quentin) lundi 20 - mardi 21 ; C (équipe) 13 - mercredi 22 fixe la fin du projet.
    // B : fin au plus tard 22 (Quentin travaille le mercredi), 2 jours → début au plus tard 21 ; marge ]21, 22] = 1.
    // A : dernier jour de Paule avant le 21 → lundi 20 ; 2 jours → début au plus tard vendredi 17 ; marge totale ]14, 20] chez Paule = 16, 17, 20 → 3 ;
    //     marge libre ]14, 19] = 16, 17 → 2.
    const r = criticalPath({
      calendar: team,
      tasks: [
        { id: 'A', start: '2031-10-13', end: '2031-10-14', calendar: paule },
        { id: 'B', start: '2031-10-20', end: '2031-10-21', calendar: quentin },
        { id: 'C', start: '2031-10-13', end: '2031-10-22' },
      ],
      links: [{ pred: 'A', succ: 'B' }],
    });
    expect(byId(r, 'B')).toMatchObject({ duration: 2, lateStart: '2031-10-21', lateFinish: '2031-10-22', totalFloat: 1, freeFloat: 1, critical: false });
    expect(byId(r, 'A')).toMatchObject({ duration: 2, lateStart: '2031-10-17', lateFinish: '2031-10-20', totalFloat: 3, freeFloat: 2, critical: false });
    expect(byId(r, 'C')).toMatchObject({ totalFloat: 0, critical: true });
  });

  it('retard sur une dépendance compté sur le calendrier du prédécesseur', () => {
    // A (Paule) 13 - jeudi 16 → B (Quentin) mercredi 15 - jeudi 16. Paule ne travaille pas le 15 : ]14, 16] chez elle = 16 → 1 jour de retard (l'équipe : 2).
    const r = criticalPath({ calendar: team, tasks: [{ id: 'A', start: '2031-10-13', end: '2031-10-16', calendar: paule }, { id: 'B', start: '2031-10-15', end: '2031-10-16', calendar: quentin }], links: [{ pred: 'A', succ: 'B' }] });
    expect(r.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 1 }]);
    expect(byId(r, 'A')).toMatchObject({ freeFloat: -1, critical: true });
  });

  it('jalon successeur : le prédécesseur peut finir le jour même, sur ses propres jours', () => {
    // A (Quentin) 13-14 → jalon M le vendredi 17. Quentin ne travaille pas le vendredi : fin au plus tard jeudi 16 ; marge ]14, 16] = 15, 16 → 2.
    const r = criticalPath({ calendar: team, tasks: [{ id: 'A', start: '2031-10-13', end: '2031-10-14', calendar: quentin }, { id: 'M', start: '2031-10-17', end: '2031-10-17', milestone: true }], links: [{ pred: 'A', succ: 'M' }] });
    expect(byId(r, 'A')).toMatchObject({ lateFinish: '2031-10-16', lateStart: '2031-10-15', totalFloat: 2, freeFloat: 2 });
    expect(byId(r, 'M')).toMatchObject({ duration: 0, totalFloat: 0, critical: true });
  });

  it('absence au milieu d’une tâche : la durée et le début au plus tard suivent la personne', () => {
    const lou = calendarFor('Lou', { team: teamData, people: [person('Lou', { off: [{ from: '2031-10-15', to: '2031-10-15', part: 'day' }] })], project: null }).calendar;
    // B (Lou) 13-17 : 13, 14, 16, 17 → 4 jours. C (équipe) 13 - mardi 21. Fin au plus tard 21 ; 3 jours de Lou en arrière : 20, 17, 16 → début au plus tard 16.
    const r = criticalPath({ calendar: team, tasks: [{ id: 'B', start: '2031-10-13', end: '2031-10-17', calendar: lou }, { id: 'C', start: '2031-10-13', end: '2031-10-21' }], links: [] });
    expect(byId(r, 'B')).toMatchObject({ duration: 4, lateStart: '2031-10-16', lateFinish: '2031-10-21', totalFloat: 2 });
  });

  it('demi-journée : le vendredi matin de la personne compte 1 jour', () => {
    const half = createWorkCalendar({ weeks: [[1, 2, 3, 4, { day: 5, part: 'am' }]] });
    const r = criticalPath({ calendar: team, tasks: [{ id: 'B', start: '2031-10-17', end: '2031-10-17', calendar: half }, { id: 'C', start: '2031-10-13', end: '2031-10-20' }], links: [] });
    expect(byId(r, 'B')).toMatchObject({ duration: 1, totalFloat: 1, lateFinish: '2031-10-20' });
    const none = criticalPath({ calendar: team, tasks: [{ id: 'B', start: '2031-10-17', end: '2031-10-17', calendar: quentin }, { id: 'C', start: '2031-10-13', end: '2031-10-20' }], links: [] });
    expect(byId(none, 'B')).toMatchObject({ duration: 0, totalFloat: 1 });
  });

  it('changement de rythme daté au milieu d’une tâche : chaque jour prend le rythme en vigueur', () => {
    // Rémi passe du lundi-vendredi au lundi-jeudi le mercredi 15. B (Rémi) 13-17 : 13, 14, 15, 16 → 4 jours. C (équipe) 13 - vendredi 24.
    // Fin au plus tard : jeudi 23 ; marge ]17, 23] = 20, 21, 22, 23 → 4 (l'équipe : 5) ; début au plus tard : 3 jours en arrière → lundi 20.
    const remi = calendarFor('Rémi', { team: teamData, people: [person('Rémi', { rhythms: [{ from: '2031-10-15', rhythm: week([1, 2, 3, 4]) }] })], project: null }).calendar;
    const r = criticalPath({ calendar: team, tasks: [{ id: 'B', start: '2031-10-13', end: '2031-10-17', calendar: remi }, { id: 'C', start: '2031-10-13', end: '2031-10-24' }], links: [] });
    expect(byId(r, 'B')).toMatchObject({ duration: 4, lateFinish: '2031-10-23', lateStart: '2031-10-20', totalFloat: 4 });
  });

  it('non-régression : chaque tâche au calendrier de l’équipe donne le même résultat que sans calendrier par tâche', () => {
    const tasks = [
      { id: 'A', start: '2031-10-13', end: '2031-10-17' },
      { id: 'B', start: '2031-10-16', end: '2031-10-20' },
      { id: 'C', start: '2031-10-20', end: '2031-10-21' },
      { id: 'M', start: '2031-10-24', end: '2031-10-24', milestone: true },
    ];
    const links = [{ pred: 'A', succ: 'B' }, { pred: 'A', succ: 'C' }, { pred: 'C', succ: 'M' }];
    const plain = criticalPath({ calendar: team, tasks, links });
    const each = criticalPath({ calendar: team, tasks: tasks.map((x) => ({ ...x, calendar: team })), links });
    expect(each).toEqual(plain);
    // A : fin au plus tard min(24, avant le 22 de B → 21, avant le 23 de C → 22) = mardi 21 ; marge ]17, 21] = 2 ; marge libre : B commence le 16 → −2.
    expect(byId(plain, 'A')).toMatchObject({ totalFloat: 2, freeFloat: -2, lateFinish: '2031-10-21', lateStart: '2031-10-15' });
    expect(plain.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 2 }]);
  });

  it('calendrier de l’équipe non lu : aucune marge, même si des tâches portent un calendrier', () => {
    const r = criticalPath({ calendar: null, tasks: [{ id: 'B', start: '2031-10-13', end: '2031-10-14', calendar: paule }], links: [] });
    expect(r.status).toBe('no_calendar');
    expect(r.tasks).toEqual([]);
  });
});

describe('jours de chaque ligne (responsable, origine, mention de repli)', () => {
  const today = '2031-10-13';
  const calendars: WorkcalCalendars = { team: teamData, people: [person('Paule', { rhythms: [{ from: '2000-01-01', rhythm: week([1, 2, 4, 5]) }] })], project: null };

  it('la personne nommée : ses jours, et l’origine le dit', () => {
    const dd = dueDaysFrom({ calendars, readsPeople: true, me: 'moi' }, today);
    const r = rowDaysOf('Paule', dd, { calendar: team, origin: 'team' });
    expect(r.origin).toBe('jours de Paule');
    expect(r.mention).toBeNull();
    expect(r.calendar && isWorkday(r.calendar, '2031-10-15')).toBe(false);
  });

  it('responsable vide : les jours de l’équipe, sans mention', () => {
    const dd = dueDaysFrom({ calendars, readsPeople: true, me: 'moi' }, today);
    expect(rowDaysOf(null, dd, { calendar: team, origin: 'team' })).toEqual({ calendar: team, origin: 'jours de l’équipe', mention: null });
    expect(rowDaysOf('  ', dd, { calendar: team, origin: 'team' })).toEqual({ calendar: team, origin: 'jours de l’équipe', mention: null });
  });

  it('nom sans ligne de jours : les jours de base (comportement de calendarFor)', () => {
    const dd = dueDaysFrom({ calendars, readsPeople: true, me: 'moi' }, today);
    const r = rowDaysOf('Inconnu', dd, { calendar: team, origin: 'team' });
    expect(r.origin).toBe('jours de l’équipe');
    expect(r.mention).toBeNull();
    expect(r.calendar && isWorkday(r.calendar, '2031-10-15')).toBe(true);
  });

  it('compte sans workcal.people : repli sur l’équipe, avec une mention sur la ligne', () => {
    const dd = dueDaysFrom({ calendars: { ...calendars, people: [] }, readsPeople: false, me: 'moi' }, today);
    expect(rowDaysOf('Paule', dd, { calendar: team, origin: 'team' })).toEqual({ calendar: team, origin: 'jours de l’équipe', mention: 'jours de l’équipe : jours de Paule non lus' });
    // Jours non lus du tout (lecture en échec) : même repli.
    expect(rowDaysOf('Paule', null, { calendar: team, origin: 'team' }).mention).toBe('jours de l’équipe : jours de Paule non lus');
  });

  it('équipe non lue : aucun calendrier, donc aucune marge', () => {
    const dd = dueDaysFrom({ calendars, readsPeople: true, me: 'moi' }, today);
    expect(rowDaysOf('Paule', dd, null).calendar).toBeNull();
  });

  it('projet prêté : les jours portés par le prêt (personne nommée du prêteur)', () => {
    const lent: WorkcalCalendars = { team: teamData, people: [], project: { team: teamData, people: [person('Paule', { rhythms: [{ from: '2000-01-01', rhythm: week([1, 2, 4, 5]) }] })] } };
    const dd = dueDaysFrom({ calendars: lent, readsPeople: true, me: 'moi' }, today);
    const r = rowDaysOf('Paule', dd, { calendar: team, origin: 'project' });
    expect(r.origin).toBe('jours du projet');
    expect(r.calendar && isWorkday(r.calendar, '2031-10-15')).toBe(false);
    expect(rowDaysOf(null, dd, { calendar: team, origin: 'project' }).origin).toBe('jours du projet');
  });
});
