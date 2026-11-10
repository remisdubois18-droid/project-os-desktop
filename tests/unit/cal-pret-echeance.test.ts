/**
 * CAL-j (D-136 Q1, Q3, Q4 (a), Q5 (a), Q6 (a), D-181) — l'échéance et le retard d'un prêt en jours de travail : `relayDue` avec un calendrier et
 * `dueText`, noyau pur. Dates écrites en dur ; `TZ=Europe/Paris` ; aucune lecture de l'horloge. Chaque essai est marqué « rouge attendu » (avant le
 * code) ou « témoin » (vert avant et après). Tous les calendriers viennent de `calendarFor` (le seul résolveur) ; les phrases portent l'apostrophe
 * typographique (U+2019), jamais l'apostrophe droite.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RELAY_LIMITS } from '../../src/core/contracts/project-relay';
import { addDays, isIsoDate } from '../../src/core/domain/dates';
import { lentVerdict } from '../../src/core/domain/relay-guard';
import { relayDue, type RelayDays } from '../../src/core/domain/project-relay';
import { dueText, lentWindowText } from '../../src/core/domain/relay-text';
import { calendarFor, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';

const INITIAL_TZ = process.env.TZ;
process.env.TZ = 'Europe/Paris';
beforeAll(() => {
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over });
const day = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const rhythm = (days: number[]) => ({ weeks: [days.map((d) => ({ day: d, part: 'day' as const }))], anchor: null });
/** Jours comptés pour un prêt chez celui qui prête : `calendarFor(null, …)` sur les jours de l'équipe (jamais une personne). */
const teamDays = (t: TeamCalendarData | null): RelayDays => {
  const r = calendarFor(null, { team: t, people: [], project: null } as WorkcalCalendars);
  return { calendar: r.calendar, origin: r.origin as RelayDays['origin'] };
};
/** Chez celui qui tient le projet : les jours portés par le prêt (l'équipe du prêteur). */
const carriedDays = (t: TeamCalendarData): RelayDays => {
  const r = calendarFor(null, { team: null, people: [], project: { team: t, people: [] } } as WorkcalCalendars);
  return { calendar: r.calendar, origin: r.origin as RelayDays['origin'] };
};
const say = (until: string, today: string, days?: RelayDays | null) => dueText(relayDue(until, today, days), until);

const ALL_SENTENCES: string[] = [];
const sayAll = (until: string, today: string, days?: RelayDays | null) => {
  const t = say(until, today, days);
  ALL_SENTENCES.push(t);
  return t;
};

describe('CAL-j — retard en jours de travail (Q4 (a))', () => {
  const t = teamDays(team({ rhythm: null }));
  it('fin vendredi 2026-08-07, lundi à vendredi : samedi et dimanche « En retard » sans nombre ; lundi 1 ; mardi 2 [rouge attendu : relayDue ignore le calendrier]', () => {
    expect(relayDue('2026-08-07', '2026-08-08', t)).toMatchObject({ state: 'overdue', days: 0, counted: 'workdays' });
    expect(sayAll('2026-08-07', '2026-08-08', t)).toBe('En retard');
    expect(relayDue('2026-08-07', '2026-08-09', t)).toMatchObject({ state: 'overdue', days: 0, counted: 'workdays' });
    expect(sayAll('2026-08-07', '2026-08-09', t)).toBe('En retard');
    expect(relayDue('2026-08-07', '2026-08-10', t)).toMatchObject({ state: 'overdue', days: 1, counted: 'workdays' });
    expect(sayAll('2026-08-07', '2026-08-10', t)).toBe('En retard de 1 jour de travail (jours de l’équipe)');
    expect(relayDue('2026-08-07', '2026-08-11', t)).toMatchObject({ state: 'overdue', days: 2, counted: 'workdays' });
    expect(sayAll('2026-08-07', '2026-08-11', t)).toBe('En retard de 2 jours de travail (jours de l’équipe)');
  });
  it('« en retard » commence le lendemain de l’échéance : le jour même est « aujourd’hui », jamais « en retard » [témoin pour l’état : vert avant et après]', () => {
    expect(relayDue('2026-08-07', '2026-08-07', t).state).toBe('today');
    expect(relayDue('2026-08-07', '2026-08-08', t).state).toBe('overdue');
  });
  it('Q1 : équipe fermée du jeudi 2026-08-06 au dimanche 09, fin le mercredi 05, vu le lundi 10 → 1 [rouge attendu]', () => {
    const closed = teamDays(team({ closed: [day('2026-08-06', '2026-08-09')] }));
    expect(relayDue('2026-08-05', '2026-08-10', closed)).toMatchObject({ state: 'overdue', days: 1, counted: 'workdays' });
    expect(sayAll('2026-08-05', '2026-08-10', closed)).toBe('En retard de 1 jour de travail (jours de l’équipe)');
  });
  it('Q7 : fin le mercredi 2027-05-05, vu le vendredi 07 → 1 avec l’Ascension du jeudi 06, 2 avec l’Ascension retirée pour 2027 [rouge attendu]', () => {
    expect(relayDue('2027-05-05', '2027-05-07', teamDays(null))).toMatchObject({ state: 'overdue', days: 1 });
    expect(relayDue('2027-05-05', '2027-05-07', teamDays(team({ holidaysOff: [{ year: 2027, key: 'ascension' }] })))).toMatchObject({ state: 'overdue', days: 2 });
  });
  it('CAL-k : équipe en lundi à jeudi à partir du lundi 2031-09-08, fin le jeudi 11, vu le lundi 15 → 1 (2 sans le rythme daté) [rouge attendu]', () => {
    const dated = teamDays(team({ rhythms: [{ from: '2031-09-08', rhythm: rhythm([1, 2, 3, 4]) }] }));
    expect(relayDue('2031-09-11', '2031-09-15', dated)).toMatchObject({ state: 'overdue', days: 1 });
    expect(relayDue('2031-09-11', '2031-09-15', teamDays(null))).toMatchObject({ state: 'overdue', days: 2 });
  });
  it('Q6 : après-midi du lundi 2026-08-10 fermé, fin le vendredi 07, vu le mardi 11 → 2 (une demi-journée compte 1, pas 1,5) [rouge attendu]', () => {
    const half = teamDays(team({ closed: [day('2026-08-10', '2026-08-10', 'pm')] }));
    expect(relayDue('2026-08-07', '2026-08-11', half)).toMatchObject({ state: 'overdue', days: 2, counted: 'workdays' });
  });
  it('CAL-i (Q5) : Alsace-Moselle cochée, fin le mardi 2030-12-24, vu le vendredi 27 → 1 ; sans la case → 2 [rouge attendu]', () => {
    expect(relayDue('2030-12-24', '2030-12-27', teamDays(team({ alsaceMoselle: true })))).toMatchObject({ state: 'overdue', days: 1 });
    expect(relayDue('2030-12-24', '2030-12-27', teamDays(team({ alsaceMoselle: false })))).toMatchObject({ state: 'overdue', days: 2 });
  });
});

describe('CAL-j — jours restants (jamais affichés) et états', () => {
  const t = teamDays(null);
  it('vendredi 2026-10-30 → fin lundi 11-02 : upcoming, 1 ; mercredi 11-04 : upcoming, 3 ; jeudi 11-05 : later, 4 [rouge attendu : 3, 5, 6 en jours du calendrier]', () => {
    expect(relayDue('2026-11-02', '2026-10-30', t)).toMatchObject({ state: 'upcoming', days: 1, counted: 'workdays' });
    expect(relayDue('2026-11-04', '2026-10-30', t)).toMatchObject({ state: 'upcoming', days: 3, counted: 'workdays' });
    expect(relayDue('2026-11-05', '2026-10-30', t)).toMatchObject({ state: 'later', days: 4, counted: 'workdays' });
  });
  it('l’état « soon » reste la constante propre au relais (3) [témoin : vert avant et après]', () => {
    expect(RELAY_LIMITS.soonDays).toBe(3);
  });
});

describe('CAL-j — la date n’est jamais déplacée : l’écran dit « tombe un jour non travaillé »', () => {
  const t = teamDays(team());
  it('fin le samedi 2026-08-08 : vendredi 07 → upcoming, 0 ; samedi 08 → aujourd’hui ; lundi 10 → en retard de 1 [rouge attendu]', () => {
    expect(relayDue('2026-08-08', '2026-08-07', t)).toMatchObject({ state: 'upcoming', days: 0, counted: 'workdays' });
    expect(sayAll('2026-08-08', '2026-08-07', t)).toBe('À rendre le 08/08/2026 : tombe un jour non travaillé (jours de l’équipe)');
    expect(sayAll('2026-08-08', '2026-08-08', t)).toBe('À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe)');
    expect(sayAll('2026-08-08', '2026-08-10', t)).toBe('En retard de 1 jour de travail (jours de l’équipe)');
  });
  it('un jour travaillé : rien n’est ajouté ; un retard n’ajoute jamais « tombe un jour non travaillé » [rouge attendu pour les mots d’origine]', () => {
    expect(sayAll('2026-11-14', '2026-11-12', teamDays(team({ worked: [day('2026-11-14')] })))).toBe('À rendre le 14/11/2026');
    expect(sayAll('2026-11-13', '2026-11-13', t)).toBe('À rendre aujourd’hui');
    expect(sayAll('2026-08-07', '2026-08-11', teamDays(team({ closed: [day('2026-08-07')] })))).toBe('En retard de 2 jours de travail (jours de l’équipe)');
  });
});

describe('CAL-j — les trois origines et leurs mots', () => {
  it('équipe, projet, départ : mots exacts, une apostrophe typographique partout [rouge attendu]', () => {
    const asTeam = teamDays(team());
    const asProject = carriedDays(team());
    const asDefault = teamDays(null);
    expect(asTeam.origin).toBe('team');
    expect(asProject.origin).toBe('project');
    expect(asDefault.origin).toBe('default');
    expect(sayAll('2026-08-07', '2026-08-11', asTeam)).toBe('En retard de 2 jours de travail (jours de l’équipe)');
    expect(sayAll('2026-08-04', '2026-08-07', asProject)).toBe('En retard de 3 jours de travail (jours du projet)');
    expect(sayAll('2026-08-07', '2026-08-11', asDefault)).toBe('En retard de 2 jours de travail (lundi à vendredi hors fériés, jours de départ)');
    expect(sayAll('2026-08-08', '2026-08-07', asProject)).toBe('À rendre le 08/08/2026 : tombe un jour non travaillé (jours du projet)');
    expect(sayAll('2026-08-08', '2026-08-07', asDefault)).toBe('À rendre le 08/08/2026 : tombe un jour non travaillé (lundi à vendredi hors fériés, jours de départ)');
  });
  it('aucune apostrophe droite (U+0027), jamais « (s) », « absence », « relais », « paquet », « empreinte » dans aucune phrase rendue [rouge attendu : aucune phrase rendue avant le code]', () => {
    expect(ALL_SENTENCES.length).toBeGreaterThan(10);
    for (const s of ALL_SENTENCES) {
      expect(s, s).not.toContain("'");
      expect(s, s).not.toMatch(/\(s\)|absence|relais|paquet|empreinte/i);
    }
    expect(ALL_SENTENCES.some((s) => s.includes('’'))).toBe(true);
    // Les phrases d'aujourd'hui (sans calendrier) n'ont pas non plus d'apostrophe droite.
    expect(dueText(relayDue('2026-10-30', '2026-10-30'), '2026-10-30')).not.toContain("'");
  });
});

describe('CAL-j — jours non lus et bornes (aucune exception)', () => {
  it('jours non lus (null) : jours du calendrier, la phrase le dit [rouge attendu]', () => {
    expect(relayDue('2026-08-07', '2026-08-11', null)).toMatchObject({ state: 'overdue', days: 4, counted: 'calendar' });
    expect(sayAll('2026-08-07', '2026-08-11', null)).toBe('En retard de 4 jours (jours du calendrier)');
    expect(relayDue('2026-08-14', '2026-08-11', null)).toMatchObject({ state: 'upcoming', days: 3, counted: 'calendar' });
    expect(sayAll('2026-08-14', '2026-08-11', null)).toBe('À rendre le 14/08/2026');
  });
  it('fin 3026-08-10 vue le 2026-08-11 : later, jours du calendrier, « À rendre le 10/08/3026 » [rouge attendu]', () => {
    const t = teamDays(null);
    expect(relayDue('3026-08-10', '2026-08-11', t)).toMatchObject({ state: 'later', counted: 'calendar' });
    expect(sayAll('3026-08-10', '2026-08-11', t)).toBe('À rendre le 10/08/3026');
  });
  it('fin 1999-12-30 vue le 2000-01-03 : overdue, 4, jours du calendrier [rouge attendu]', () => {
    expect(relayDue('1999-12-30', '2000-01-03', teamDays(null))).toMatchObject({ state: 'overdue', days: 4, counted: 'calendar' });
    expect(sayAll('1999-12-30', '2000-01-03', teamDays(null))).toBe('En retard de 4 jours (jours du calendrier)');
  });
  it('fin 0999-12-31 (date réelle pour isRealDate, hors de 2000 à 2999) vue le 2026-08-11 : overdue, jours du calendrier [rouge attendu]', () => {
    const due = relayDue('0999-12-31', '2026-08-11', teamDays(null));
    expect(due).toMatchObject({ state: 'overdue', counted: 'calendar' });
    expect(due.days).toBeGreaterThan(300_000);
  });
  it('fin 0001-01-01 : { state: none, days: 0 }, sans « counted » (isRealDate faux) [témoin : vert avant et après]', () => {
    expect(relayDue('0001-01-01', '2026-08-11', teamDays(null))).toEqual({ state: 'none', days: 0 });
  });
  it('retard long, toujours en jours de travail : sept jours sur sept, fin 2026-08-07 vue le 2029-08-10 → 1099 jours de travail [rouge attendu]', () => {
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });
    const every: RelayDays = { calendar: cal, origin: 'team' };
    expect(relayDue('2026-08-07', '2029-08-10', every)).toMatchObject({ state: 'overdue', days: 1099, counted: 'workdays' });
    const text = sayAll('2026-08-07', '2029-08-10', every);
    expect(text).toBe('En retard de 1099 jours de travail (jours de l’équipe)');
    expect(text).not.toContain('jours du calendrier');
  });
  it('jours restants au-delà de 3 ans : fin 2029-08-11 → later, 1096, jours de travail ; fin 2029-08-12 → later, 1097, jours du calendrier, « À rendre le 12/08/2029 » [rouge attendu]', () => {
    const every: RelayDays = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] }), origin: 'team' };
    expect(relayDue('2029-08-11', '2026-08-11', every)).toMatchObject({ state: 'later', days: 1096, counted: 'workdays' });
    expect(relayDue('2029-08-12', '2026-08-11', every)).toMatchObject({ state: 'later', days: 1097, counted: 'calendar' });
    expect(sayAll('2029-08-12', '2026-08-11', every)).toBe('À rendre le 12/08/2029');
  });
  it('aucune exception pour aucune des bornes, quel que soit le calendrier [rouge attendu : counted absent]', () => {
    for (const [until, today] of [['3026-08-10', '2026-08-11'], ['1999-12-30', '2000-01-03'], ['0999-12-31', '2026-08-11'], ['2999-12-31', '2999-12-30'], ['2000-01-01', '1999-12-31'], ['2026-08-11', '3000-01-01']] as const) {
      for (const days of [teamDays(null), null] as const) {
        expect(() => dueText(relayDue(until, today, days), until), `${until} ${today}`).not.toThrow();
        expect(relayDue(until, today, days).counted, `${until} ${today}`).toBeDefined();
      }
    }
  });
});

describe('CAL-j — ce qui ne change pas', () => {
  it('sans calendrier : exactement le résultat d’avant (toEqual, aucun champ ajouté) [témoin : vert avant et après]', () => {
    const today = '2026-10-30';
    expect(relayDue(null, today)).toEqual({ state: 'none', days: 0 });
    expect(relayDue('2026-10-30', today)).toEqual({ state: 'today', days: 0 });
    expect(relayDue('2026-11-02', today)).toEqual({ state: 'upcoming', days: 3 });
    expect(relayDue('2026-11-03', today)).toEqual({ state: 'later', days: 4 });
    expect(relayDue('2026-10-27', today)).toEqual({ state: 'overdue', days: 3 });
    expect(dueText(relayDue('2026-10-27', today), '2026-10-27')).toBe('En retard de 3 jours');
    expect(dueText(relayDue('2026-10-29', today), '2026-10-29')).toBe('En retard de 1 jour');
  });
  it('garde de F3B : fin vendredi 2026-08-07, aujourd’hui samedi 08 → overdueDays 1 (jours du calendrier) et « il devait être rendu le 07/08/2026 » [témoin : vert avant et après]', () => {
    const verdict = lentVerdict({ role: 'gave', kind: 'lend', state: 'open', counterpartName: 'Marie', until: '2026-08-07', openedAt: '2026-08-03T08:00:00.000Z' }, '2026-08-08');
    expect(verdict).toMatchObject({ kind: 'ask', overdueDays: 1 });
    if (verdict.kind !== 'ask') throw new Error('refus attendu');
    expect(lentWindowText(verdict).body).toContain('il devait être rendu le 07/08/2026');
  });
  it('aucune lecture de l’horloge : ni Date.now, ni new Date() sans argument [témoin : vert avant et après]', () => {
    const Real = Date;
    let reads = 0;
    class Spy extends Real {
      constructor(...args: unknown[]) {
        if (args.length === 0) reads += 1;
        // @ts-expect-error — transmission des arguments du constructeur natif
        super(...args);
      }
      static override now(): number {
        reads += 1;
        return Real.now();
      }
    }
    vi.stubGlobal('Date', Spy);
    try {
      const d = teamDays(null);
      dueText(relayDue('2026-08-07', '2026-08-11', d), '2026-08-07');
      dueText(relayDue('2026-08-14', '2026-08-11', null), '2026-08-14');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(reads).toBe(0);
  });
});

describe('CAL-j — le calendrier de l’e2e : pretCalendars(J)', () => {
  type Params = { rhythm: { weeks: { day: number; part: string }[][]; anchor: null }; closed: { from: string; to: string; part: string }[]; worked: unknown[]; alsaceMoselle: boolean; holidaysOff: { year: number; key: string }[] };
  const load = async (): Promise<(j: string) => { paul: Params; marie: Params }> => (await import('../e2e/helpers/cal-pret-calendrier')).pretCalendars as never;
  const toCalendars = (p: Params): RelayDays => teamDays({ rhythm: p.rhythm as never, rhythms: [], closed: p.closed as never, worked: [], alsaceMoselle: p.alsaceMoselle, holidaysOff: p.holidaysOff });
  const DAYS = ['2031-03-10', '2031-03-11', '2031-03-12', '2031-03-13', '2031-03-14', '2031-03-15', '2031-03-16', '2031-12-29', '2031-12-31', '2031-04-11', '2031-05-05'];
  for (const j of DAYS) {
    it(`J = ${j} : chez Paul J et J+2 non travaillés, J+1 et J+3 travaillés ; chez Marie J à J+3 travaillés [rouge attendu : le module n’existe pas]`, async () => {
      expect(isIsoDate(j)).toBe(true);
      const { paul, marie } = (await load())(j);
      const p = toCalendars(paul).calendar;
      const m = toCalendars(marie).calendar;
      expect([isWorkday(p, j), isWorkday(p, addDays(j, 1)), isWorkday(p, addDays(j, 2)), isWorkday(p, addDays(j, 3))]).toEqual([false, true, false, true]);
      expect([0, 1, 2, 3].map((n) => isWorkday(m, addDays(j, n)))).toEqual([true, true, true, true]);
    });
  }
  it('les fériés retirés couvrent l’année précédente, l’année de J et la suivante : une construction qui les oublie échoue [rouge attendu]', async () => {
    const { paul } = (await load())('2031-12-31');
    expect(new Set(paul.holidaysOff.map((h) => h.year))).toEqual(new Set([2030, 2031, 2032]));
    expect(paul.alsaceMoselle).toBe(false);
  });
});
