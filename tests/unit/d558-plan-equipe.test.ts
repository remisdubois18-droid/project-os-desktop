/** Plan de l'équipe (D-558) : lignes, jours pris, absences, plusieurs tâches le même jour. */
import { describe, expect, it } from 'vitest';
import { weekOf } from '../../src/core/domain/calendar-weeks';
import { teamPlan, type TeamTask } from '../../src/core/domain/team-plan';
import type { WorkcalCalendars } from '../../src/core/domain/workcal-resolve';

const days = weekOf('2029-03-07').days; // lundi 5 au dimanche 11 mars 2029
const t = (id: string, person: string | null, start: string, end: string, closed = false): TeamTask => ({ id, person, start, end, closed });
const calendars = {
  team: null,
  project: null,
  people: [{ name: 'Nadia Benali', account: null, rhythm: null, rhythms: [], worked: [], off: [{ from: '2029-03-06', to: '2029-03-06', part: 'day' }] }],
} as unknown as WorkcalCalendars;

describe('plan de l’équipe', () => {
  it('« Sans responsable » d’abord, puis les personnes par ordre alphabétique, même sans tâche', () => {
    const rows = teamPlan(days, [t('a', 'Nadia Benali', '2029-03-05', '2029-03-06'), t('b', null, '2029-03-05', '2029-03-05')], ['Émile Roy', 'Nadia Benali'], calendars);
    expect(rows.map((r) => r.person)).toEqual([null, 'Émile Roy', 'Nadia Benali']);
    expect(rows[1]).toMatchObject({ busy: 0, worked: 5, lanes: 0 });
  });
  it('compte les jours pris sur les jours travaillés de la personne ; une absence n’est jamais prise', () => {
    const [nadia] = teamPlan(days, [t('a', ' Nadia Benali ', '2029-03-01', '2029-03-20')], [], calendars);
    expect(nadia).toMatchObject({ person: 'Nadia Benali', worked: 4, busy: 4, several: 0 });
    expect(nadia!.days[1]).toMatchObject({ off: 'full', absent: true, count: 0 });
    expect(nadia!.days[5]).toMatchObject({ off: 'full', absent: false });
  });
  it('deux tâches ouvertes le même jour : deux lignes, un jour à plusieurs ; une tâche terminée ne compte pas', () => {
    const [r] = teamPlan(days, [t('a', 'Julien Morel', '2029-03-05', '2029-03-07'), t('b', 'Julien Morel', '2029-03-07', '2029-03-08'), t('c', 'Julien Morel', '2029-03-08', '2029-03-09', true)], [], null);
    expect(r).toMatchObject({ busy: 4, several: 1, lanes: 2 });
    expect(r!.bars.map((b) => [b.task.id, b.lane])).toEqual([['a', 0], ['b', 1], ['c', 0]]);
  });
  it('l’une finit à midi, l’autre commence l’après-midi (D-1368) : jamais deux à la fois ; la journée reste prise', () => {
    const [r] = teamPlan(days, [{ ...t('a', 'Julien Morel', '2029-03-05', '2029-03-07'), halves: { start: false, end: true } }, { ...t('b', 'Julien Morel', '2029-03-07', '2029-03-08'), halves: { start: true, end: false } }], [], null);
    expect(r).toMatchObject({ busy: 4, several: 0 });
    // Les deux marques sur un même jour ne comptent pas : la tâche prend la journée.
    const [one] = teamPlan(days, [{ ...t('a', 'Julien Morel', '2029-03-05', '2029-03-05'), halves: { start: true, end: true } }], [], null);
    expect(one).toMatchObject({ busy: 1, several: 0 });
  });
  it('sans responsable et hors de la période : aucune ligne vide', () => {
    expect(teamPlan(days, [t('a', null, '2029-04-01', '2029-04-02')], [], null)).toEqual([]);
  });
});
