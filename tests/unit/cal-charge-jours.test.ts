/**
 * CAL-g (D-132 (2), D-136 Q1, Q3 (1), Q6 (a), D-170) — la charge se répartit au prorata des jours de travail de la ressource (journée 1,
 * demi-journée 0,5, jour non travaillé 0) ; la capacité de la période est la capacité saisie réduite des jours non travaillés. Domaine pur :
 * horloge absente, dates écrites en dur, calendriers passés en paramètre. Paramètre facultatif : absent = jours de départ (lundi à vendredi,
 * fériés de métropole) ; `null` = jours du calendrier.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { WorkcalRhythm } from '../../src/core/contracts/api/workcal';
import { calendarFor, type PersonCalendarData, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { computeWorkload, distributeLoad, periodOf, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.cal-charge', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function action(fields: FieldValues, st = 'a_faire'): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey: 'action',
    ref: `A-${seq}`,
    title: `Élément ${seq}`,
    state: st,
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over });
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over });
const cals = (people: PersonCalendarData[] = [], teamData: TeamCalendarData | null = null): WorkcalCalendars => ({ team: teamData, people, project: null });
const span = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const rhythm = (...days: (number | { day: number; part: 'am' | 'pm' | 'day' })[]): WorkcalRhythm => ({ weeks: [days.map((d) => (typeof d === 'number' ? { day: d, part: 'day' as const } : d))], anchor: null });
const loadsOf = (m: Map<string, number>) => Object.fromEntries([...m.entries()].map(([k, v]) => [k, Math.round(v * 100) / 100]));

describe('distributeLoad : prorata des jours de travail', () => {
  it('10 du vendredi 7 au lundi 10 août 2026 : 5 et 5 en lundi-vendredi (au lieu de 7,5 et 2,5 en jours du calendrier)', () => {
    const ldv = calendarFor(null, cals()).calendar;
    expect(loadsOf(distributeLoad('week', 10, '2026-08-07', '2026-08-10', ldv))).toEqual({ '2026-08-03': 5, '2026-08-10': 5 });
    // `null` = jours du calendrier, comme avant le chantier.
    expect(loadsOf(distributeLoad('week', 10, '2026-08-07', '2026-08-10', null))).toEqual({ '2026-08-03': 7.5, '2026-08-10': 2.5 });
    // Paramètre absent = jours de départ.
    expect(loadsOf(distributeLoad('week', 10, '2026-08-07', '2026-08-10'))).toEqual({ '2026-08-03': 5, '2026-08-10': 5 });
  });

  it('une seule date : toute la charge dans sa période ; aucune date : rien ; fin avant début : traité comme une seule date', () => {
    expect(loadsOf(distributeLoad('week', 3, null, '2026-08-12'))).toEqual({ '2026-08-10': 3 });
    expect(loadsOf(distributeLoad('week', 3, '2026-08-12', null))).toEqual({ '2026-08-10': 3 });
    expect(distributeLoad('week', 3, null, null).size).toBe(0);
    expect(loadsOf(distributeLoad('week', 3, '2026-08-20', '2026-08-12'))).toEqual({ '2026-08-10': 3 });
  });

  it('demi-journées : le mercredi après-midi non travaillé compte 0,5 (3,5 jours de poids du vendredi 7 au mercredi 12)', () => {
    const calendar = createWorkCalendar({ weeks: [[1, 2, { day: 3, part: 'am' }, 4, 5]] });
    // vendredi 7 (1) | lundi 10 (1) + mardi 11 (1) + mercredi 12 (0,5) = 3,5 : 7 j → 2 et 5.
    expect(loadsOf(distributeLoad('week', 7, '2026-08-07', '2026-08-12', calendar))).toEqual({ '2026-08-03': 2, '2026-08-10': 5 });
  });

  it('élément sans aucun jour de travail entre début et fin : repli en jours du calendrier, jamais de charge perdue', () => {
    const closed = calendarFor(null, cals([], team({ closed: [span('2026-08-07', '2026-08-10')] }))).calendar;
    expect(loadsOf(distributeLoad('week', 10, '2026-08-07', '2026-08-10', closed))).toEqual({ '2026-08-03': 7.5, '2026-08-10': 2.5 });
  });

  it('dates hors 2000–2999 : aucune erreur, charge conservée', () => {
    const ldv = calendarFor(null, cals()).calendar;
    for (const [s, e] of [
      ['1999-12-27', '2000-01-05'],
      ['2999-12-29', '3000-01-05'],
      ['1500-01-01', '3500-01-01'],
    ] as const) {
      const out = distributeLoad('week', 10, s, e, ldv);
      expect(Math.round([...out.values()].reduce((a, b) => a + b, 0) * 1e6) / 1e6, `${s} → ${e}`).toBe(10);
    }
  });
});

describe('computeWorkload : jours de la ressource', () => {
  const claire = (extra: Partial<PersonCalendarData> = {}) => person('Claire', extra);
  const one = (items: Item[], calendars: WorkcalCalendars | null | undefined, capacities: Record<string, number> = {}) =>
    computeWorkload(def, state, items, capacities, calendars === undefined ? undefined : calendars === null ? null : { calendars, asOf: '2026-08-08' });
  const cellsOf = (w: ReturnType<typeof computeWorkload>, name: string) => w.resources.find((r) => r.resource === name)!.cells.map((c) => [c.period, c.load]);

  it('lundi-vendredi : 10 du vendredi 7 au lundi 10 août → 5 et 5 pour une personne sans jours renseignés', () => {
    const w = one([action({ responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })], cals());
    expect(cellsOf(w, 'Claire')).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    // Sans paramètre : jours de départ ; `null` : jours du calendrier.
    expect(cellsOf(one([action({ responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })], undefined), 'Claire')).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect(cellsOf(one([action({ responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })], null), 'Claire')).toEqual([['2026-08-03', 7.5], ['2026-08-10', 2.5]]);
  });

  it('une personne à rythme propre (lundi à jeudi) : 5 et 5 ; une autre ressource sans jours renseignés garde ceux de l’équipe (6,67 et 3,33)', () => {
    const calendars = cals([person('Paul', { rhythm: rhythm(1, 2, 3, 4) })]);
    const items = [
      action({ responsable: 'Paul', charge: 10, debut: '2026-08-06', echeance: '2026-08-10' }),
      action({ responsable: 'Marie', charge: 10, debut: '2026-08-06', echeance: '2026-08-10' }),
    ];
    const w = one(items, calendars);
    expect(cellsOf(w, 'Paul')).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect(cellsOf(w, 'Marie')).toEqual([['2026-08-03', 6.67], ['2026-08-10', 3.33]]);
  });

  it('absence d’une semaine entière : la charge d’un élément de deux semaines tombe entièrement dans l’autre (10 et 0)', () => {
    const calendars = cals([claire({ off: [span('2026-08-10', '2026-08-14')] })]);
    const w = one([action({ responsable: 'Claire', charge: 10, debut: '2026-08-03', echeance: '2026-08-14' })], calendars);
    expect(cellsOf(w, 'Claire')).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
  });

  it('l’asOf est sans effet : chaque jour prend son rythme (CAL-r)', () => {
    const calendars = cals([person('Paul', { rhythms: [{ from: '2026-08-01', rhythm: rhythm(1, 2, 3, 4) }, { from: '2026-08-10', rhythm: rhythm(1, 2, 3, 4, 5) }] })]);
    const items = [action({ responsable: 'Paul', charge: 9, debut: '2026-08-06', echeance: '2026-08-11' })];
    const asOf = (d: string) => computeWorkload(def, state, items, {}, { calendars, asOf: d });
    // jeudi 6 (lundi-jeudi) 1 | vendredi 7 (non travaillé) 0 ; lundi 10 et mardi 11 (lundi-vendredi dès le 10) 2 → 3 et 6.
    expect(cellsOf(asOf('2026-08-01'), 'Paul')).toEqual([['2026-08-03', 3], ['2026-08-10', 6]]);
    expect(cellsOf(asOf('2027-02-01'), 'Paul')).toEqual(cellsOf(asOf('2026-08-01'), 'Paul'));
  });

  it('élément sans aucun jour de travail : réparti en jours du calendrier, une phrase le dit ; les autres éléments ne changent pas', () => {
    const calendars = cals([claire({ off: [span('2026-08-07', '2026-08-10')] })]);
    const w = one(
      [
        action({ responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' }),
        action({ responsable: 'Claire', charge: 6, debut: '2026-08-05', echeance: '2026-08-12' }),
      ],
      calendars,
    );
    // Premier : 7,5 + 2,5 (calendrier) ; second : mercredi 5, jeudi 6 | mardi 11, mercredi 12 → 3 et 3.
    expect(cellsOf(w, 'Claire')).toEqual([['2026-08-03', 10.5], ['2026-08-10', 5.5]]);
    const text = w.explanations.join(' ');
    expect(text).toContain('1 élément n’a aucun jour de travail entre son début et sa fin');
    expect(text).toContain('répartie en jours du calendrier');
    expect(text).not.toContain('(s)');
    expect(one([action({ responsable: 'Claire', charge: 6, debut: '2026-08-05', echeance: '2026-08-12' })], calendars).explanations.join(' ')).not.toContain('aucun jour de travail entre');
  });

  it('les phrases : jours calendaires remplacé, jours qui servent ; avec `null`, jours du calendrier dits', () => {
    const items = [action({ responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })];
    const text = one(items, cals()).explanations.join(' ');
    expect(text).not.toContain('jours calendaires');
    expect(text).toContain('au prorata des jours de travail de la ressource');
    expect(text).toContain('Les jours de travail d’une ressource sont ceux de la personne de même nom, sinon ceux de l’équipe');
    expect(one(items, null).explanations.join(' ')).toContain('jours du calendrier');
  });
});

describe('computeWorkload : origine des jours par ressource', () => {
  const items = [
    action({ responsable: 'Claire', charge: 1, echeance: '2026-08-10' }),
    action({ responsable: 'Dan', charge: 1, echeance: '2026-08-10' }),
    action({ charge: 1, echeance: '2026-08-10' }),
  ];
  const origins = (w: ReturnType<typeof computeWorkload>) => Object.fromEntries(w.resources.map((r) => [r.label, r.days ? [r.days.origin, r.days.person] : null]));

  it('personne renseignée → ses jours ; équipe réglée → jours de l’équipe ; rien de réglé → départ ; `null` → calendrier ; sans ressource → jours de base', () => {
    const w = computeWorkload(def, state, items, {}, { calendars: cals([person('Claire')], team()), asOf: '2026-08-08' });
    expect(origins(w)).toEqual({ Claire: ['person', 'Claire'], Dan: ['team', null], 'Sans ressource': ['team', null] });
    const d = computeWorkload(def, state, items, {}, { calendars: cals(), asOf: '2026-08-08' });
    expect(origins(d)).toEqual({ Claire: ['default', null], Dan: ['default', null], 'Sans ressource': ['default', null] });
    expect(origins(computeWorkload(def, state, items, {}, null))).toEqual({ Claire: ['calendar', null], Dan: ['calendar', null], 'Sans ressource': ['calendar', null] });
    // Sans paramètre : jours de départ.
    expect(origins(computeWorkload(def, state, items, {}))).toEqual({ Claire: ['default', null], Dan: ['default', null], 'Sans ressource': ['default', null] });
  });
});

describe('computeWorkload : capacité de la période', () => {
  const claire = (extra: Partial<PersonCalendarData> = {}) => person('Claire', extra);
  const run = (items: Item[], calendars: WorkcalCalendars, capacities: Record<string, number>) => computeWorkload(def, state, items, capacities, { calendars, asOf: '2026-08-08' });
  const cell = (w: ReturnType<typeof computeWorkload>, name: string, period: string) => w.resources.find((r) => r.resource === name)!.cells.find((c) => c.period === period)!;
  const itemIn = (resource: string, due = '2026-08-12', load = 2) => action({ responsable: resource, charge: load, echeance: due });

  it('capacité saisie 5 ; deux jours non travaillés : 3 pour la semaine, et la cellule le dit ; la semaine pleine n’a rien à dire', () => {
    const w = run([itemIn('Claire', '2026-08-12'), itemIn('Claire', '2026-08-19')], cals([claire({ off: [span('2026-08-12', '2026-08-13')] })]), { Claire: 5 });
    expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(3);
    expect(cell(w, 'Claire', '2026-08-17').capacity).toBeUndefined();
    expect(w.resources[0]!.capacity).toBe(5);
  });

  it('règle 1 : aucun jour de travail dans la période → 0 ; une charge à date unique y est une surcharge, dite avec les deux capacités', () => {
    const w = run([itemIn('Claire', '2026-08-12', 2)], cals([claire({ off: [span('2026-08-10', '2026-08-14')] })]), { Claire: 5 });
    expect(cell(w, 'Claire', '2026-08-10')).toMatchObject({ capacity: 0, overload: true, load: 2 });
    expect(w.alerts).toHaveLength(1);
    expect(w.alerts[0]!.message).toContain('Surcharge : Claire — Semaine du 10/08/2026 : 2 j');
    expect(w.alerts[0]!.message).toContain('capacité de la période de 0 j');
    expect(w.alerts[0]!.message).toContain('5 j saisis');
  });

  it('le message d’alerte reste mot pour mot quand la capacité n’est pas réduite', () => {
    const w = run([itemIn('Claire', '2026-08-12', 7)], cals(), { Claire: 5 });
    expect(w.alerts).toEqual([{ resource: 'Claire', period: '2026-08-10', message: 'Surcharge : Claire — Semaine du 10/08/2026 : 7 j pour une capacité du projet de 5 j (dépassement de 2 j).' }]);
  });

  it('la surcharge se juge sur la capacité de la période : 4 j sur 3 de capacité de période (5 saisis) → surcharge ; 4 j sur 5 → aucune', () => {
    const off = cals([claire({ off: [span('2026-08-12', '2026-08-13')] })]);
    expect(cell(run([itemIn('Claire', '2026-08-12', 4)], off, { Claire: 5 }), 'Claire', '2026-08-10')).toMatchObject({ capacity: 3, overload: true });
    expect(cell(run([itemIn('Claire', '2026-08-12', 4)], cals([claire()]), { Claire: 5 }), 'Claire', '2026-08-10').overload).toBe(false);
  });

  it('règle 2 : le rythme seul sert de référence — un temps partiel (lundi à jeudi) ne réduit pas ; un lundi non travaillé réduit à 3 ; un vendredi travaillé en plus ne dépasse jamais la capacité saisie', () => {
    const part = rhythm(1, 2, 3, 4);
    const base = (extra: Partial<PersonCalendarData>) => run([itemIn('Claire', '2026-08-12')], cals([claire({ rhythm: part, ...extra })]), { Claire: 4 });
    expect(cell(base({}), 'Claire', '2026-08-10').capacity).toBeUndefined();
    expect(cell(base({ off: [span('2026-08-10')] }), 'Claire', '2026-08-10').capacity).toBe(3);
    expect(cell(base({ worked: [span('2026-08-14')] }), 'Claire', '2026-08-10').capacity).toBeUndefined();
    // Un jour travaillé en plus compense une absence de la même période : lundi absent, vendredi travaillé → 4 jours sur 4 : pleine.
    expect(cell(base({ off: [span('2026-08-10')], worked: [span('2026-08-14')] }), 'Claire', '2026-08-10').capacity).toBeUndefined();
  });

  it('demi-journées : le mercredi après-midi habituel ne réduit pas ; une absence du jeudi réduit de 1 sur 4,5', () => {
    const r = rhythm(1, 2, { day: 3, part: 'am' }, 4, 5);
    const w = (extra: Partial<PersonCalendarData>) => run([itemIn('Claire', '2026-08-12')], cals([claire({ rhythm: r, ...extra })]), { Claire: 9 });
    expect(cell(w({}), 'Claire', '2026-08-10').capacity).toBeUndefined();
    expect(cell(w({ off: [span('2026-08-13')] }), 'Claire', '2026-08-10').capacity).toBe(7); // 9 × 3,5 / 4,5
  });

  it('règle 2 arrondie au centième', () => {
    const w = run([itemIn('Claire', '2026-08-12')], cals([claire({ off: [span('2026-08-12')] })]), { Claire: 5 });
    expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(4);
    const x = run([itemIn('Claire', '2026-08-12')], cals([claire({ rhythm: rhythm(1, 2, 3), off: [span('2026-08-12')] })]), { Claire: 5 });
    expect(cell(x, 'Claire', '2026-08-10').capacity).toBe(3.33); // 5 × 2 / 3
  });

  describe('rythme de deux semaines : semaine A lundi-vendredi (lundi 3 août), semaine B vide', () => {
    const alternate: WorkcalRhythm = { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' as const })), []], anchor: '2026-08-03' };
    const items = [itemIn('Claire', '2026-08-05'), itemIn('Claire', '2026-08-12'), itemIn('Claire', '2026-08-19')];
    it('semaine vide sans jour noté travaillé : capacité 0 (règle 1) ; la semaine pleine n’est pas réduite', () => {
      const w = run(items, cals([claire({ rhythm: alternate })]), { Claire: 5 });
      expect(cell(w, 'Claire', '2026-08-03').capacity).toBeUndefined();
      expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(0);
      expect(cell(w, 'Claire', '2026-08-17').capacity).toBeUndefined();
    });
    it('semaine vide avec un samedi travaillé : règle 3, semaine moyenne du rythme (2,5 jours) → 5 × 1 / 2,5 = 2', () => {
      const w = run(items, cals([claire({ rhythm: alternate, worked: [span('2026-08-15')] })]), { Claire: 5 });
      expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(2);
    });
    it('règle 3 plafonnée : trois jours travaillés dans la semaine vide donnent 5 × 3 / 2,5, plafonné à 5', () => {
      const w = run(items, cals([claire({ rhythm: alternate, worked: [span('2026-08-13', '2026-08-15')] })]), { Claire: 5 });
      expect(cell(w, 'Claire', '2026-08-10').capacity).toBeUndefined();
    });
    it('un élément de deux semaines dont la seconde est fermée : 10 et 0 ; la capacité de la seconde est 0', () => {
      const w = run([action({ responsable: 'Claire', charge: 10, debut: '2026-08-03', echeance: '2026-08-14' })], cals([claire({ rhythm: alternate })]), { Claire: 5 });
      expect(cellsOf(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
      expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(0);
    });
    const cellsOf = (w: ReturnType<typeof computeWorkload>) => w.resources[0]!.cells.map((c) => [c.period, c.load]);
  });

  it('ce qui réduit : fermeture de l’équipe et jour férié (le lundi de Pâques 6 avril 2026) ; ce que le rythme change de la semaine moyenne ne réduit pas', () => {
    const w = run([itemIn('Dan', '2026-04-08')], cals([], team({ closed: [span('2026-04-09')] })), { Dan: 5 });
    expect(cell(w, 'Dan', '2026-04-06').capacity).toBe(3); // lundi de Pâques férié + jeudi 9 fermé
  });

  it('la fermeture de l’équipe vaut pour la personne sauf jour noté travaillé (Q1) : capacité 4', () => {
    const w = run([itemIn('Claire', '2026-08-12')], cals([claire({ worked: [span('2026-08-13')] })], team({ closed: [span('2026-08-13', '2026-08-14')] })), { Claire: 5 });
    expect(cell(w, 'Claire', '2026-08-10').capacity).toBe(4);
  });

  it('`null` (jours du calendrier) et paramètre absent : aucune réduction en jours du calendrier ; départ : le lundi férié réduit', () => {
    const items = [itemIn('Dan', '2026-04-08')];
    expect(cell(computeWorkload(def, state, items, { Dan: 5 }, null), 'Dan', '2026-04-06').capacity).toBeUndefined();
    expect(cell(computeWorkload(def, state, items, { Dan: 5 }), 'Dan', '2026-04-06').capacity).toBe(4);
  });
});

describe('computeWorkload : bornes 2000–2999, jamais d’erreur', () => {
  const run = (items: Item[], capacities: Record<string, number> = {}) => computeWorkload(def, state, items, capacities, { calendars: cals([person('Claire')]), asOf: '2026-08-08' });
  const total = (w: ReturnType<typeof computeWorkload>) => Math.round(w.resources.reduce((a, r) => a + r.cells.reduce((b, c) => b + c.load, 0), 0) * 100) / 100;

  it('la semaine du 27 décembre 1999 (à cheval sur 2000) : aucune erreur, charge conservée, capacité saisie gardée', () => {
    const monday = periodOf('week', '1999-12-30').key;
    expect(monday).toBe('1999-12-27');
    const w = run([action({ responsable: 'Claire', charge: 5, debut: '1999-12-28', echeance: '2000-01-05' }), action({ responsable: 'Claire', charge: 2, echeance: '1999-12-29' })], { Claire: 5 });
    expect(total(w)).toBe(7);
    const cell = w.resources[0]!.cells.find((c) => c.period === monday)!;
    expect(cell.capacity).toBeUndefined(); // partie hors bornes comptée en jours du calendrier : jamais réduite à tort
    expect(w.explanations.join(' ')).toContain('1 élément n’a aucun jour de travail entre son début et sa fin');
  });

  it('la semaine du 30 décembre 2999 (à cheval sur 3000) : aucune erreur, charge conservée', () => {
    const p = periodOf('week', '2999-12-30');
    const w = run([action({ responsable: 'Claire', charge: 5, debut: '2999-12-29', echeance: '3000-01-04' }), action({ responsable: 'Claire', charge: 2, echeance: '2999-12-31' })], { Claire: 5 });
    expect(total(w)).toBe(7);
    expect(w.resources[0]!.cells.some((c) => c.period === p.key)).toBe(true);
  });

  it('dates très hors bornes (1500, 3500) : aucune erreur', () => {
    const w = run([action({ responsable: 'Claire', charge: 4, debut: '1500-03-01', echeance: '1500-03-20' }), action({ responsable: 'Claire', charge: 4, echeance: '3500-03-01' })], { Claire: 5 });
    expect(total(w)).toBe(8);
  });

  it('un élément de mille ans (2000 → 2999) reste borné : charge conservée, périodes mensuelles', () => {
    const monthly = { ...state, config: { ...state.config!, workload: { ...state.config!.workload!, period: 'month' as const } } };
    const w = computeWorkload(def, monthly, [action({ responsable: 'Claire', charge: 100000, debut: '2000-01-03', echeance: '2999-12-30' })], {}, { calendars: cals([person('Claire')]), asOf: '2026-08-08' });
    expect(Math.abs(total(w) - 100000)).toBeLessThan(100); // arrondis au centième de chaque mois
    expect(w.explanations.join(' ')).not.toContain('aucun jour de travail entre');
    expect(w.periods.length).toBeGreaterThan(11000);
  });
});

describe('scénario de l’essai e2e : ancré sur le lundi de la semaine en cours, il donne les mêmes nombres quel que soit le jour de la semaine', () => {
  // Même construction que `tests/e2e/cal-charge-jours.spec.ts` : lundi de la semaine du jour (`periodOf`), équipe sept jours sur sept fermée le samedi et le dimanche
  // de cette semaine, aucun férié retenu ; Claire du lundi au vendredi, non travaillé le mercredi et le jeudi. Dan : 6 j du vendredi au mardi suivant → 2 et 4.
  const plan = (today: string) => {
    const monday = periodOf('week', today).start;
    const d = (n: number) => {
      const [y, m, day] = monday.split('-').map(Number) as [number, number, number];
      const t = new Date(Date.UTC(y, m - 1, day + n));
      return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
    };
    const year = Number(monday.slice(0, 4));
    const keys = frenchHolidays(2000).map((h) => h.key);
    const calendars: WorkcalCalendars = {
      team: team({
        rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null },
        closed: [span(d(5), d(6))],
        holidaysOff: [year - 1, year, year + 1].flatMap((y) => keys.map((key) => ({ year: y, key }))),
      }),
      people: [person('Claire', { rhythms: [{ from: d(-70), rhythm: rhythm(1, 2, 3, 4, 5) }], off: [span(d(2), d(3))] })],
      project: null,
    };
    const items = [action({ responsable: 'Claire', charge: 4, echeance: d(2) }), action({ responsable: 'Dan', charge: 6, debut: d(4), echeance: d(8) })];
    return { monday, w: computeWorkload(def, state, items, { Claire: 5 }, { calendars, asOf: today }) };
  };
  const days = [...Array.from({ length: 7 }, (_, i) => `2026-08-${String(10 + i).padStart(2, '0')}`), '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  it.each(days)('le jour réel %s', (today) => {
    const { monday, w } = plan(today);
    const dan = w.resources.find((r) => r.resource === 'Dan')!;
    const claire = w.resources.find((r) => r.resource === 'Claire')!;
    expect(dan.cells.map((c) => c.load)).toEqual([2, 4]);
    expect(claire.cells[0]).toMatchObject({ period: monday, load: 4, capacity: 3, overload: true });
    expect(dan.days).toEqual({ origin: 'team', person: null });
    expect(claire.days).toEqual({ origin: 'person', person: 'Claire' });
  });
});
