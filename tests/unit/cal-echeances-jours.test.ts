/**
 * CAL-d (D-132 (1), PD-1, PD-2, PD-3) — la règle « dans N jours ou moins » compte en jours de travail, le jour même et le jour d'échéance compris.
 * Dates écrites en dur, aucun appel à l'horloge. Lundi à vendredi, sans férié en août 2026 (le 15 août est un samedi).
 */
import { describe, expect, it } from 'vitest';
import { dueFireKey, dueMatches, type DueTrigger } from '../../src/core/domain/automation-rules';
import { calendarFor, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { HOLIDAY_KEYS } from '../../src/core/domain/public-holidays';
import { workdaysLeft } from '../../src/core/domain/workdays';

const IN = (days: number): DueTrigger => ({ kind: 'dueIn', days });
const none: WorkcalCalendars = { team: null, people: [], project: null };
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const team = (closed: { from: string; to: string; part: 'day' }[] = []): WorkcalCalendars => ({
  team: { rhythm: null, closed, worked: [], alsaceMoselle: false, holidaysOff: [] },
  people: [],
  project: null,
});
const calOf = (c: WorkcalCalendars = none, name: string | null = null) => calendarFor(name, c, { asOf: '2026-08-06' }).calendar;
const acts = (n: number, due: string, today: string, c: WorkcalCalendars = none, name: string | null = null) => dueMatches(IN(n), due, today, { cal: calOf(c, name) });

describe('CAL-d : la table de D-132 (1)', () => {
  it('échéance le lundi 10 août 2026, lundi à vendredi : « dans 3 jours » agit le jeudi 6, pas le mercredi 5', () => {
    expect(acts(3, '2026-08-10', '2026-08-06')).toBe(true);
    expect(acts(3, '2026-08-10', '2026-08-05')).toBe(false);
  });
  it('les nombres de jours de travail restants : jeudi 3, mercredi 4, vendredi 2, samedi, dimanche et lundi 1', () => {
    const cal = calOf();
    const left = (d: string) => workdaysLeft(cal, d, '2026-08-10');
    expect([left('2026-08-05'), left('2026-08-06'), left('2026-08-07'), left('2026-08-08'), left('2026-08-09'), left('2026-08-10')]).toEqual([4, 3, 2, 1, 1, 1]);
    for (const [n, day, want] of [[2, '2026-08-07', true], [1, '2026-08-07', false], [1, '2026-08-08', true], [1, '2026-08-09', true]] as const) expect(acts(n, '2026-08-10', day), `${n} ${day}`).toBe(want);
  });
  it('le jour d’échéance compte 1 et la règle agit (PD-3 : « dans 1 jour » agit le jour d’échéance travaillé)', () => {
    expect(acts(1, '2026-08-10', '2026-08-10')).toBe(true);
    expect(acts(3, '2026-08-10', '2026-08-10')).toBe(true);
  });
});

describe('CAL-d : échéance un jour non travaillé (PD-1)', () => {
  it('samedi 8 août : mercredi 3, jeudi 2, vendredi 1, samedi 0 ; la règle agit dès que le compte vaut N ou moins, 0 compris', () => {
    const cal = calOf();
    expect(['2026-08-05', '2026-08-06', '2026-08-07', '2026-08-08'].map((d) => workdaysLeft(cal, d, '2026-08-08'))).toEqual([3, 2, 1, 0]);
    expect(acts(3, '2026-08-08', '2026-08-04')).toBe(false);
    expect(acts(3, '2026-08-08', '2026-08-05')).toBe(true);
    expect(acts(1, '2026-08-08', '2026-08-07')).toBe(true);
    expect(acts(1, '2026-08-08', '2026-08-06')).toBe(false);
    expect(acts(1, '2026-08-08', '2026-08-08')).toBe(true);
  });
});

describe('CAL-d : « N jours ou moins » n’est jamais manqué', () => {
  it('application fermée du jeudi au dimanche : ouverte le lundi 10 (compte 1), la règle « dans 3 jours » agit', () => {
    expect(acts(3, '2026-08-10', '2026-08-10')).toBe(true);
  });
  it('équipe fermée du jeudi 6 au dimanche 9, échéance le lundi 10 : la règle agit le mardi 4 (compte 3), pas le lundi 3 (compte 4)', () => {
    const closed = team([span('2026-08-06', '2026-08-09')]);
    expect(workdaysLeft(calOf(closed), '2026-08-04', '2026-08-10')).toBe(3);
    expect(acts(3, '2026-08-10', '2026-08-04', closed)).toBe(true);
    expect(acts(3, '2026-08-10', '2026-08-03', closed)).toBe(false);
  });
  it('un samedi « travaillé quand même » compte', () => {
    const c: WorkcalCalendars = { team: { rhythm: null, closed: [], worked: [span('2026-08-08')], alsaceMoselle: false, holidaysOff: [] }, people: [], project: null };
    expect(workdaysLeft(calOf(c), '2026-08-07', '2026-08-10')).toBe(3);
  });
});

describe('CAL-d : le calendrier de la personne nommée responsable, sinon celui de l’équipe', () => {
  const paul: WorkcalCalendars = { ...none, people: [{ name: 'Paul', rhythm: null, off: [span('2026-08-06', '2026-08-07')], worked: [] }] };
  it('absent le jeudi et le vendredi, Paul n’a plus que le mercredi et le lundi : « dans 2 jours » agit le mercredi 5 pour lui, jeudi 6 pour l’équipe', () => {
    expect(acts(2, '2026-08-10', '2026-08-05', paul, 'Paul')).toBe(true);
    expect(acts(2, '2026-08-10', '2026-08-04', paul, 'Paul')).toBe(false);
    expect(acts(2, '2026-08-10', '2026-08-05', paul, ' Paul ')).toBe(true); // espaces de bord retirés (PD-5)
    expect(acts(2, '2026-08-10', 'pas-un-jour', paul, 'Paul')).toBe(false);
    expect(acts(2, '2026-08-10', '2026-08-05', paul, 'Claire')).toBe(false); // sans jours renseignés : ceux de l’équipe
    expect(acts(2, '2026-08-10', '2026-08-07', paul, 'Claire')).toBe(true);
    expect(acts(2, '2026-08-10', '2026-08-05', paul, null)).toBe(false);
  });
});

describe('CAL-d : après l’échéance (PD-2)', () => {
  it('agit tant qu’elle n’a jamais agi, à la condition que la règle existât avant l’échéance', () => {
    const cal = calOf();
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-12', { cal, ruleFrom: '2026-08-01' })).toBe(true);
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-12', { cal, ruleFrom: '2026-08-10' })).toBe(true);
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-12', { cal, ruleFrom: '2026-08-11' })).toBe(false);
  });
  it('une règle créée aujourd’hui n’agit pas sur une carte déjà en retard, mais agit sur une échéance à venir', () => {
    const cal = calOf();
    expect(dueMatches(IN(3), '2026-08-05', '2026-08-06', { cal, ruleFrom: '2026-08-06' })).toBe(false);
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-06', { cal, ruleFrom: '2026-08-06' })).toBe(true);
  });
});

describe('CAL-d : sans calendrier, la règle n’agit pas (PD-4)', () => {
  it('dueIn sans calendrier ne devine pas ; « aujourd’hui » et « dépassée » restent des comparaisons de dates', () => {
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-06')).toBe(false);
    expect(dueMatches(IN(3), '2026-08-10', '2026-08-06', { cal: null })).toBe(false);
    expect(dueMatches({ kind: 'dueToday' }, '2026-08-08', '2026-08-08')).toBe(true);
    expect(dueMatches({ kind: 'overdue' }, '2026-08-08', '2026-08-09')).toBe(true);
    expect(dueMatches({ kind: 'overdue' }, '2026-08-08', '2026-08-08')).toBe(false);
  });
});

describe('CAL-d : la marque ne dépend pas du calendrier', () => {
  it('dueFireKey est celle de T12c : changer le calendrier ne fait jamais agir deux fois', () => {
    expect(dueFireKey(IN(3), '2026-08-10')).toBe('2026-08-10:in3');
    const closed = team([span('2026-08-06', '2026-08-09')]);
    // Le même couple (règle, carte, échéance) a la même clé que le calendrier soit celui de départ ou celui de l’équipe fermée.
    expect(acts(3, '2026-08-10', '2026-08-06')).toBe(true);
    expect(acts(3, '2026-08-10', '2026-08-06', closed)).toBe(true);
    expect(dueFireKey(IN(3), '2026-08-10')).toBe('2026-08-10:in3');
  });
});

describe('CAL-d : le calendrier que posent les essais de bout en bout', () => {
  // Les e2e `t12-echeances` et `cal-echeances-jours` posent : sept jours sur sept, aucun férié retenu, des fermetures autour du jour réel. Essayé ici sur
  // les sept jours de la semaine (2031-03-10 est un lundi) et sur des fériés, pour que l'e2e ne dépende ni du jour de la semaine ni d'un férié.
  const seven = (y: number): WorkcalCalendars => ({
    team: {
      rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null },
      closed: [span('2031-03-12', '2031-03-13')],
      worked: [],
      alsaceMoselle: false,
      holidaysOff: [y - 1, y, y + 1].flatMap((yy) => HOLIDAY_KEYS.map((key) => ({ year: yy, key }))),
    },
    people: [],
    project: null,
  });
  it('chacun des sept jours de la semaine, un férié (25 décembre, 1er janvier) et un lundi de Pâques comptent, hors fermetures', () => {
    const cal = calendarFor(null, seven(2031), { asOf: '2031-03-10' }).calendar;
    for (const d of ['2031-03-10', '2031-03-11', '2031-03-14', '2031-03-15', '2031-03-16', '2031-03-17', '2031-03-18']) expect(workdaysLeft(cal, d, d), d).toBe(1);
    for (const d of ['2031-03-12', '2031-03-13']) expect(workdaysLeft(cal, d, d), d).toBe(0); // fermés
    const holidays = calendarFor(null, seven(2031), { asOf: '2031-12-24' }).calendar;
    for (const d of ['2031-12-25', '2032-01-01', '2031-04-14']) expect(workdaysLeft(holidays, d, d), d).toBe(1);
  });
  it('J = lundi 10 mars 2031, fermé à J+1 et J+2 : échéance J+3 = 2 jours de travail, échéance J+4 = 3 ; une personne absente à J+3 et J+4 : 1', () => {
    const base = seven(2031);
    const closed = { ...base, team: { ...base.team!, closed: [span('2031-03-11', '2031-03-12')] } };
    const withPaul: WorkcalCalendars = { ...closed, people: [{ name: 'Paul', rhythm: null, off: [span('2031-03-13', '2031-03-14')], worked: [] }] };
    const team = calendarFor(null, closed, { asOf: '2031-03-10' }).calendar;
    const paul = calendarFor('Paul', withPaul, { asOf: '2031-03-10' }).calendar;
    expect(workdaysLeft(team, '2031-03-10', '2031-03-13')).toBe(2);
    expect(workdaysLeft(team, '2031-03-10', '2031-03-14')).toBe(3);
    expect(workdaysLeft(paul, '2031-03-10', '2031-03-14')).toBe(1);
    expect(acts(2, '2031-03-13', '2031-03-10', closed)).toBe(true);
    expect(acts(2, '2031-03-14', '2031-03-10', closed)).toBe(false);
    expect(acts(2, '2031-03-14', '2031-03-10', withPaul, 'Paul')).toBe(true);
  });
});
