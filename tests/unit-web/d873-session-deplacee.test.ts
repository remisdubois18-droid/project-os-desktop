/** D-873, D-1226 : une session de plusieurs jours se déplace d'un bloc, par son dernier jour, qui porte la pastille. */
import { describe, expect, it } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { planCalendarMove } from '../../src/renderer/features/projects/calendar-move/calendar-move-plan';
import { item } from '../fixtures/bao14/items';

const def = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.deploiement' && e.definition.version === '1.1.0')!.definition;
const session = (fields: Record<string, string>) => item('S1', 'session_formation', null, fields);

describe('D-873 — déplacer une session dans le calendrier', () => {
  it('le dernier jour suit, dans les deux sens, et « Annuler » retrouve les deux dates', () => {
    const s = session({ date_session: '2027-03-10', dernier_jour: '2027-03-11' });
    expect(planCalendarMove(def, s, '2027-03-17', null)).toMatchObject({
      ok: true,
      fields: { date_session: '2027-03-16', dernier_jour: '2027-03-17' },
      before: { date_session: '2027-03-10', dernier_jour: '2027-03-11' },
      start: '2027-03-16',
      end: '2027-03-17',
    });
    expect(planCalendarMove(def, s, '2027-03-03', null)).toMatchObject({ fields: { date_session: '2027-03-02', dernier_jour: '2027-03-03' } });
  });

  it('en jours de travail : du jeudi au vendredi, déposée un lundi, elle commence le vendredi', () => {
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    expect(planCalendarMove(def, session({ date_session: '2027-03-11', dernier_jour: '2027-03-12' }), '2027-03-22', cal)).toMatchObject({ fields: { date_session: '2027-03-19', dernier_jour: '2027-03-22' } });
  });

  it('une session d’un jour, avec ou sans dernier jour écrit', () => {
    expect(planCalendarMove(def, session({ date_session: '2027-03-10' }), '2027-03-17', null)).toMatchObject({ fields: { date_session: '2027-03-17' } });
    const plan = planCalendarMove(def, session({ date_session: '2027-03-10', dernier_jour: '2027-03-10' }), '2027-03-17', null);
    expect(plan).toMatchObject({ ok: true, fields: { date_session: '2027-03-17', dernier_jour: '2027-03-17' } });
  });
});
