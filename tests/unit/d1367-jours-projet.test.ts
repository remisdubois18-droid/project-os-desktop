/** Jours de travail propres à un projet (D-1367) : ce qui est posé par-dessus ceux de l'équipe. Dates comptées à la main, mai et août 2027. */
import { describe, expect, it } from 'vitest';
import type { WorkcalProjectDays, WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { calendarsForProject, LentCopyError, projectsWithDays } from '../../src/core/domain/workcal-lent';
import { canonicalProjectDays, followsTeam, NO_PROJECT_DAYS, projectDayLines, readProjectDays } from '../../src/core/domain/workcal-project';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { countWorkdays, isWorkday, workParts } from '../../src/core/domain/workdays';

const span = (from: string, to = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const week = (...days: number[]) => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const TEAM: WorkcalTeam = { source: 'team', rhythm: null, rhythms: [], closed: [span('2027-08-02', '2027-08-13')], worked: [span('2027-05-15')], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const CLAIRE = { name: 'Claire', account: null, rhythm: week(1, 2, 3, 4), rhythms: [{ from: '2027-01-04', rhythm: week(1, 2, 3, 4) }], off: [span('2027-05-11')], worked: [] };
const state = (days: Partial<WorkcalProjectDays> | null): WorkcalState => ({ team: TEAM, people: [CLAIRE], self: { name: 'Paul' }, project: null, projects: [{ projectId: 'p1', days: days && { ...NO_PROJECT_DAYS, ...days } }], withdrawn: [], holidaysConfirmed: true });
const calOf = (days: Partial<WorkcalProjectDays>, who: string | null = null, projectId = 'p1') => calendarFor(who, calendarsForProject(state(days), projectId)).calendar;
const worked = (days: Partial<WorkcalProjectDays>, iso: string, who: string | null = null) => isWorkday(calOf(days, who), iso);

describe('jours propres à un projet', () => {
  it('ne changent que ce projet, et seulement ce qui est réglé', () => {
    const days = { rhythm: week(1, 2, 3, 4, 5, 6) };
    expect(worked(days, '2027-05-22')).toBe(true); // samedi
    expect(isWorkday(calOf(days, null, 'p2'), '2027-05-22')).toBe(false);
    // Fermeture de l'équipe et férié (jeudi 6 mai, Ascension) valent toujours.
    expect(worked(days, '2027-08-04')).toBe(false);
    expect(worked(days, '2027-05-06')).toBe(false);
  });

  it('travaille pendant les fermetures de l’équipe sans ouvrir les fins de semaine', () => {
    expect(countWorkdays(calOf({}), '2027-08-02', '2027-08-15')).toBe(0);
    expect(countWorkdays(calOf({ openOnClosures: true }), '2027-08-02', '2027-08-15')).toBe(10);
  });

  it('travaille les jours fériés ; une fermeture du projet passe avant un jour que l’équipe rattrape', () => {
    expect(worked({ openOnHolidays: true }, '2027-05-06')).toBe(true);
    expect(worked({}, '2027-05-15')).toBe(true);
    expect(worked({ closed: [span('2027-05-10', '2027-05-16')] }, '2027-05-15')).toBe(false);
    expect(worked({ closed: [span('2027-05-10', '2027-05-16')], worked: [span('2027-05-12')] }, '2027-05-12')).toBe(true);
  });

  it('une demi-journée fermée par le projet laisse l’autre moitié d’un jour que l’équipe rattrape', () => {
    const parts = (closed: WorkcalProjectDays['closed'], iso = '2027-05-15') => workParts(calOf({ closed }), iso);
    expect(parts([span('2027-05-15', '2027-05-15', 'am')])).toEqual({ am: false, pm: true });
    expect(parts([span('2027-05-10', '2027-05-16', 'pm')])).toEqual({ am: true, pm: false });
    expect(parts([span('2027-05-15', '2027-05-15', 'am'), span('2027-05-14', '2027-05-15', 'pm')])).toEqual({ am: false, pm: false });
    expect(parts([span('2027-05-14', '2027-05-14', 'pm')])).toEqual({ am: true, pm: true });
  });

  it('laisse à une personne son rythme, sauf si la semaine vaut pour tous ; ses absences comptent toujours', () => {
    const days = { rhythm: week(1, 2, 3, 4, 5, 6) };
    expect(worked(days, '2027-05-21', 'Claire')).toBe(false); // vendredi
    expect(worked({ ...days, everyone: true }, '2027-05-21', 'Claire')).toBe(true);
    expect(worked({ ...days, everyone: true }, '2027-05-11', 'Claire')).toBe(false);
    expect(worked({ closed: [span('2027-05-18')] }, '2027-05-18', 'Claire')).toBe(false);
  });

  it('se posent sur les jours portés par un prêt', () => {
    const lent: WorkcalState = { ...state({ worked: [span('2027-05-22')] }), carried: [{ projectId: 'p1', calendar: { team: { ...TEAM, closed: [span('2027-05-19')] }, people: [CLAIRE] } }] };
    const cal = calendarFor(null, calendarsForProject(lent, 'p1')).calendar;
    expect(['2027-05-19', '2027-05-22', '2027-08-04'].map((d) => isWorkday(cal, d))).toEqual([false, true, true]);
    expect(isWorkday(calendarFor('Claire', calendarsForProject(lent, 'p1')).calendar, '2027-05-21')).toBe(false);
    expect(projectsWithDays(lent)).toEqual(['p1']);
  });

  it('illisibles : jamais remplacés par ceux de l’équipe', () => {
    expect(() => calendarsForProject(state(null), 'p1')).toThrow(LentCopyError);
    for (const bad of [null, {}, { ...NO_PROJECT_DAYS, motif: 'x' }, { ...NO_PROJECT_DAYS, closed: [span('1850-01-01')] }, { ...NO_PROJECT_DAYS, rhythm: { weeks: [[]], anchor: null } }, { ...NO_PROJECT_DAYS, closed: [span('2027-05-12', '2027-05-10')] }]) expect(readProjectDays(bad)).toBeNull();
  });

  it('se rangent, et se disent en clair', () => {
    const d = canonicalProjectDays({ ...NO_PROJECT_DAYS, everyone: true, closed: [span('2027-05-12'), span('2027-05-10'), span('2027-05-10')] });
    expect(d).toMatchObject({ everyone: false, closed: [span('2027-05-10'), span('2027-05-12')] });
    expect(followsTeam(NO_PROJECT_DAYS)).toBe(true);
    expect(projectDayLines({ ...d, rhythm: week(1, 6), everyone: true, openOnHolidays: true, worked: [span('2027-05-15', '2027-05-16', 'am')] })).toEqual([
      'semaine : lundi, samedi, pour tous', 'travaille les jours fériés', 'fermeture le 10/05/2027', 'fermeture le 12/05/2027', 'jour travaillé du 15/05/2027 au 16/05/2027 (matin)',
    ]);
  });
});
