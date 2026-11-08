/**
 * CAL-h (D-132 (2), D-136 Q1, Q2 (1), Q3 (1), Q6 (a), D-166, D-170, D-172, D-175) — le Planning compte en jours de travail : en-tête et colonnes aux jours de
 * l'équipe (plus de samedi ni de dimanche en dur), jours d'une personne tirés de son calendrier (`planningDays`), réduction aux seuls éléments lus.
 * Noyau pur : horloge figée par construction (aucune lecture de l'heure), dates écrites en dur.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { dayNumber } from '../../src/core/domain/dates';
import { graduations, planScale, spansToPixels } from '../../src/core/domain/timeline-scale';
import { nonWorkingSpans, planningDays, planningSpan, reducePlanningDays, PLANNING_MAX_DAYS } from '../../src/core/domain/workday-spans';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { calendarFor, type PersonCalendarData, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const SEVEN = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const rhythm = (days: number[]) => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over });
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, rhythms: [], off: [], worked: [], account: null, ...over });
const cals = (t: TeamCalendarData | null, people: PersonCalendarData[] = []): WorkcalCalendars => ({ team: t, people, project: null });
const day = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const FERIES_2026 = frenchHolidays(2000).map((h) => h.key);
const cal = (c: WorkcalCalendars, name: string | null = null) => calendarFor(name, c).calendar;

const def: MethodDefinition = simpleMethod;
const action = def.objectTypes.find((t) => t.key === 'action')!;
const roles = action.roles!;
const item = (id: string, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p1', typeKey: 'action', ref: `A-${id}`, title: `Action ${id}`, state: 'todo', fields, deletedAt: null, ...extra }) as unknown as Item;
const dated = (id: string, from: string, to: string, who?: string) => item(id, { [roles.start!]: from, [roles.due!]: to, ...(who === undefined ? {} : { [roles.assignee!]: who }) });
const TYPES = ['action'];

describe('en-tête et colonnes : les jours non travaillés de l’équipe', () => {
  const from = dayNumber('2026-11-02'); // lundi
  const plan = planScale('day', 14);
  const offKeys = (c: ReturnType<typeof cal>) => graduations(from, plan, c).filter((g) => g.off).map((g) => g.key);
  it('départ (lundi à vendredi, fériés d’office) : 07, 08, 11 (Armistice, un mercredi), 14 et 15 — le code d’avant grisait 07, 08, 14, 15 et pas le 11', () => {
    expect(offKeys(cal(cals(null)))).toEqual(['2026-11-07', '2026-11-08', '2026-11-11', '2026-11-14', '2026-11-15']);
  });
  it('sept jours sur sept, équipe fermée le mardi 03, fériés d’office : le 03 et le 11, et eux seuls', () => {
    expect(offKeys(cal(cals(team({ rhythm: SEVEN, closed: [day('2026-11-03')] }))))).toEqual(['2026-11-03', '2026-11-11']);
  });
  it('sept jours sur sept, équipe fermée le mardi 03, fériés de 2026 retirés : le 03 seul', () => {
    const t = team({ rhythm: SEVEN, closed: [day('2026-11-03')], holidaysOff: FERIES_2026.map((key) => ({ year: 2026, key })) });
    expect(offKeys(cal(cals(t)))).toEqual(['2026-11-03']);
  });
  it('samedi 2026-11-07 noté « travaillé quand même » (départ) : non grisé', () => {
    expect(offKeys(cal(cals(team({ worked: [day('2026-11-07')] }))))).not.toContain('2026-11-07');
  });
  it('après-midi du mercredi 2026-11-04 fermé : partie « pm »', () => {
    const g = graduations(from, plan, cal(cals(team({ rhythm: SEVEN, closed: [day('2026-11-04', '2026-11-04', 'pm')], holidaysOff: FERIES_2026.map((key) => ({ year: 2026, key })) }))));
    expect(g.filter((x) => x.off).map((x) => [x.key, x.off])).toEqual([['2026-11-04', 'pm']]);
  });
  it('sans calendrier : rien n’est grisé, ni le samedi ni le dimanche', () => {
    expect(graduations(from, plan).filter((g) => g.off)).toEqual([]);
    expect(graduations(from, plan).every((g) => !('weekend' in g))).toBe(true);
  });
  it('échelles « par semaine » et « par mois » : rien n’est grisé', () => {
    const c = cal(cals(null));
    expect(graduations(from, planScale('week', 60), c).filter((g) => g.off)).toEqual([]);
    expect(graduations(from, planScale('month', 60), c)).toEqual([]);
  });
  it('rythme daté de l’équipe (CAL-k) : lundi à vendredi, puis lundi à jeudi à partir du lundi 2031-09-08 — le vendredi 05 n’est pas grisé, le vendredi 12 l’est', () => {
    const c = cal(cals(team({ rhythms: [{ from: '2031-09-08', rhythm: rhythm([1, 2, 3, 4]) }] })));
    const keys = graduations(dayNumber('2031-09-01'), planScale('day', 14), c).filter((g) => g.off).map((g) => g.key);
    expect(keys).not.toContain('2031-09-05');
    expect(keys).toContain('2031-09-12');
  });
});

describe('nonWorkingSpans et pixels', () => {
  it('fusionne les jours consécutifs de même partie', () => {
    expect(nonWorkingSpans(cal(cals(null)), '2026-11-02', '2026-11-15')).toEqual([day('2026-11-07', '2026-11-08'), day('2026-11-11'), day('2026-11-14', '2026-11-15')]);
  });
  it('une demi-journée est une plage de sa partie', () => {
    const c = cal(cals(team({ rhythm: SEVEN, closed: [day('2026-11-04', '2026-11-05', 'am')], holidaysOff: FERIES_2026.map((key) => ({ year: 2026, key })) })));
    expect(nonWorkingSpans(c, '2026-11-02', '2026-11-08')).toEqual([day('2026-11-04', '2026-11-05', 'am')]);
  });
  it('position et largeur en pixels : un jour = la largeur du jour, une demi-journée = la moitié (matin à gauche, après-midi à droite)', () => {
    const from = dayNumber('2026-11-02');
    expect(spansToPixels([day('2026-11-07', '2026-11-08'), day('2026-11-11', '2026-11-11', 'am'), day('2026-11-12', '2026-11-12', 'pm')], from, 26, 14)).toEqual([
      { from: '2026-11-07', to: '2026-11-08', part: 'day', left: 5 * 26, width: 2 * 26 },
      { from: '2026-11-11', to: '2026-11-11', part: 'am', left: 9 * 26, width: 13 },
      { from: '2026-11-12', to: '2026-11-12', part: 'pm', left: 10 * 26 + 13, width: 13 },
    ]);
  });
  it('une plage coupée à la fenêtre dessinée', () => {
    expect(spansToPixels([day('2026-10-30', '2026-11-03')], dayNumber('2026-11-02'), 26, 14)).toEqual([{ from: '2026-11-02', to: '2026-11-03', part: 'day', left: 0, width: 2 * 26 }]);
  });
  it('une plage hors de la fenêtre n’est pas dessinée', () => {
    expect(spansToPixels([day('2026-12-30', '2026-12-31')], dayNumber('2026-11-02'), 26, 14)).toEqual([]);
  });
  it('jours hors de 2000 à 2999 : jamais grisés, jamais d’exception', () => {
    const c = cal(cals(null));
    const low = nonWorkingSpans(c, '1999-12-25', '2000-01-05');
    expect(low.every((s) => s.from >= '2000-01-01')).toBe(true);
    const high = nonWorkingSpans(c, '2999-12-27', '3000-01-05');
    expect(high.every((s) => s.to <= '2999-12-31')).toBe(true);
    expect(() => graduations(dayNumber('3000-01-01'), planScale('day', 10), c)).not.toThrow();
    expect(graduations(dayNumber('3000-01-01'), planScale('day', 10), c).filter((g) => g.off)).toEqual([]);
  });
});

describe('planningSpan : la période d’un élément (règle de TimelineView)', () => {
  it('début par les rôles début, date, échéance ; fin par échéance, date, début', () => {
    expect(planningSpan(def, dated('a', '2026-08-10', '2026-08-14'))).toEqual({ start: '2026-08-10', end: '2026-08-14' });
    expect(planningSpan(def, item('b', { [roles.due!]: '2026-08-14' }))).toEqual({ start: '2026-08-14', end: '2026-08-14' });
    expect(planningSpan(def, item('c', { [roles.start!]: '2026-08-10' }))).toEqual({ start: '2026-08-10', end: '2026-08-10' });
  });
  it('dates inversées : échangées', () => {
    expect(planningSpan(def, dated('d', '2026-08-14', '2026-08-10'))).toEqual({ start: '2026-08-10', end: '2026-08-14' });
  });
  it('aucune date : aucune période', () => {
    expect(planningSpan(def, item('e', {}))).toBeNull();
  });
});

describe('planningDays : un calcul par calendrier distinct, jamais par ligne', () => {
  const claire = person('Claire', { off: [day('2026-08-13')] });
  const base = cals(team({ rhythm: SEVEN }), [claire]);
  const win = { from: '2026-08-01', to: '2026-08-31' };
  const run = (items: Item[], c: WorkcalCalendars = base, w = win) => planningDays({ calendars: c, def, items, typeKeys: TYPES, ...w });
  const keyOf = (r: ReturnType<typeof run>, id: string) => r.rows.find((x) => x.itemId === id)!.calendar;

  it('élément sans responsable : clé « équipe » ; « Bob », sans jours notés : équipe, avec le nom écrit gardé', () => {
    const r = run([dated('1', '2026-08-10', '2026-08-14'), dated('2', '2026-08-10', '2026-08-14', 'Bob')]);
    expect(keyOf(r, '1')).toEqual({ kind: 'team' });
    expect(keyOf(r, '2')).toEqual({ kind: 'team' });
    expect(r.rows.find((x) => x.itemId === '1')!.assignee).toBeNull();
    expect(r.rows.find((x) => x.itemId === '2')!.assignee).toBe('Bob');
    expect(r.calendars).toHaveLength(1);
  });
  it('Claire absente le jeudi 13 : la plage est sur son calendrier, limitée à la période de son élément', () => {
    const r = run([dated('1', '2026-08-10', '2026-08-14', 'Claire')]);
    expect(r.calendars).toEqual([{ key: { kind: 'person', name: 'Claire' }, origin: 'person', off: [day('2026-08-13')] }]);
  });
  it('une absence hors de toute période de ses éléments n’apparaît pas', () => {
    const c = cals(team({ rhythm: SEVEN }), [person('Claire', { off: [day('2026-08-13'), day('2026-08-20')] })]);
    const r = run([dated('1', '2026-08-10', '2026-08-14', 'Claire')], c);
    expect(JSON.stringify(r)).not.toContain('2026-08-20');
  });
  it('« Claire » écrit avec des espaces de bord et « Claire » : une seule clé (règle des noms : espaces de bord retirés, PD-5)', () => {
    const r = run([dated('1', '2026-08-10', '2026-08-14', ' Claire '), dated('2', '2026-08-12', '2026-08-18', 'Claire')]);
    expect(r.calendars.map((c) => c.key)).toEqual([{ kind: 'person', name: 'Claire' }]);
    expect(r.rows.map((x) => x.calendar)).toEqual([{ kind: 'person', name: 'Claire' }, { kind: 'person', name: 'Claire' }]);
    expect(r.calendars[0]!.off).toEqual([day('2026-08-13')]);
  });
  it('« claire » (autre casse) n’est pas la personne « Claire » : règle de calendarFor, non modifiée — équipe, nom écrit gardé', () => {
    const r = run([dated('1', '2026-08-10', '2026-08-14', 'claire')]);
    expect(keyOf(r, '1')).toEqual({ kind: 'team' });
    expect(r.rows[0]!.assignee).toBe('claire');
  });
  it('une personne nommée « Équipe » (puis « équipe ») : deux clés distinctes de l’équipe ; la ligne sans responsable n’a pas son jour, la sienne n’a pas les fermetures de l’équipe qu’elle n’a pas', () => {
    const c = cals(team({ rhythm: SEVEN }), [person('Équipe', { off: [day('2031-03-13')] }), person('équipe', { off: [day('2031-03-14')] })]);
    const r = run([dated('1', '2031-03-10', '2031-03-16', 'Équipe'), dated('2', '2031-03-10', '2031-03-16'), dated('3', '2031-03-10', '2031-03-16', 'équipe')], c, { from: '2031-03-01', to: '2031-03-31' });
    expect(r.calendars.map((x) => x.key)).toEqual([{ kind: 'team' }, { kind: 'person', name: 'Équipe' }, { kind: 'person', name: 'équipe' }]);
    expect(r.calendars[0]!.off).toEqual([]);
    expect(r.calendars[1]!.off).toEqual([day('2031-03-13')]);
    expect(r.calendars[2]!.off).toEqual([day('2031-03-14')]);
    expect(keyOf(r, '2')).toEqual({ kind: 'team' });
  });
  it('rythme d’une personne qui change (CAL-r) : lundi à mercredi depuis 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05 ; période du 2031-12-29 au 2032-01-09 → une seule plage, du 2032-01-01 (férié) au 2032-01-04', () => {
    const c = cals(null, [person('Claire', { rhythms: [{ from: '2031-09-01', rhythm: rhythm([1, 2, 3]) }, { from: '2032-01-05', rhythm: null }] })]);
    const r = run([dated('1', '2031-12-29', '2032-01-09', 'Claire')], c, { from: '2031-12-20', to: '2032-01-20' });
    expect(r.calendars[0]!.off).toEqual([day('2032-01-01', '2032-01-04')]);
  });
  it('un jour « travaillé quand même » de la personne n’est pas sur sa barre, même quand l’équipe ferme ce jour-là', () => {
    const c = cals(team({ rhythm: SEVEN, closed: [day('2026-08-12')] }), [person('Claire', { worked: [day('2026-08-12')] })]);
    const r = run([dated('1', '2026-08-10', '2026-08-14', 'Claire'), dated('2', '2026-08-10', '2026-08-14')], c);
    expect(r.calendars.find((x) => x.key.kind === 'person')!.off).toEqual([]);
    expect(r.calendars.find((x) => x.key.kind === 'team')!.off).toEqual([day('2026-08-12')]);
  });
  it('les fermetures de l’équipe valent pour la personne (Q1)', () => {
    const c = cals(team({ rhythm: SEVEN, closed: [day('2026-08-11')] }), [claire]);
    expect(run([dated('1', '2026-08-10', '2026-08-14', 'Claire')], c).calendars[0]!.off).toEqual([day('2026-08-11'), day('2026-08-13')]);
  });
  it('élément sans date : aucune ligne ; période coupée à la fenêtre', () => {
    const r = run([dated('1', '2026-07-25', '2026-08-04'), item('2', {}), dated('3', '2026-08-02', '2026-08-03', 'Claire')]);
    expect(r.rows.find((x) => x.itemId === '1')).toMatchObject({ from: '2026-08-01', to: '2026-08-04' });
    expect(r.rows.find((x) => x.itemId === '2')).toBeUndefined();
  });
  it('hors de la fenêtre : aucune ligne ; seuls les types de la vue sont lus', () => {
    const other = { ...dated('9', '2026-08-10', '2026-08-14'), typeKey: 'reunion' } as Item;
    const r = run([dated('1', '2026-09-10', '2026-09-14'), other]);
    expect(r.rows).toEqual([]);
    expect(r.calendars).toEqual([]);
  });
  it('élément en corbeille : absent', () => {
    expect(run([{ ...dated('1', '2026-08-10', '2026-08-14'), deletedAt: '2026-08-01T00:00:00.000Z' } as Item]).rows).toEqual([]);
  });
  it('fenêtre de plus de 1 200 jours : RangeError (le contrat refuse avant) ; 1 200 jours : permis', () => {
    expect(PLANNING_MAX_DAYS).toBe(1200);
    expect(() => run([], base, { from: '2026-01-01', to: '2029-04-15' })).toThrow(RangeError);
    expect(() => run([], base, { from: '2026-01-01', to: '2029-04-14' })).not.toThrow();
  });
  it('fenêtre qui touche 1999 ou 3000 : aucune exception, ces jours ne sont pas grisés', () => {
    const lo = run([dated('1', '1999-12-25', '2000-01-05')], cals(null), { from: '1999-12-20', to: '2000-01-10' });
    expect(lo.calendars[0]!.off.every((s) => s.from >= '2000-01-01')).toBe(true);
    const hi = run([dated('1', '2999-12-27', '3000-01-05')], cals(null), { from: '2999-12-20', to: '3000-01-10' });
    expect(hi.calendars[0]!.off.every((s) => s.to <= '2999-12-31')).toBe(true);
  });
  it('l’origine du calendrier : départ quand l’équipe n’a rien réglé, équipe sinon, personne', () => {
    expect(run([dated('1', '2026-08-10', '2026-08-14')], cals(null)).calendars[0]!.origin).toBe('default');
    expect(run([dated('1', '2026-08-10', '2026-08-14')], base).calendars[0]!.origin).toBe('team');
    expect(run([dated('1', '2026-08-10', '2026-08-14', 'Claire')], base).calendars[0]!.origin).toBe('person');
  });
  it('ni rythme, ni motif, ni date retirée, ni compte, ni « qui » ni « quand » dans la réponse', () => {
    const c = cals(team({ rhythm: SEVEN }), [person('Claire', { account: 'acc-secret', off: [day('2026-08-13')], rhythms: [{ from: '2026-01-01', rhythm: rhythm([1, 2, 3]) }] })]);
    const text = JSON.stringify(run([dated('1', '2026-08-10', '2026-08-14', 'Claire')], c));
    expect(text).not.toMatch(/acc-secret|rhythm|weeks|account|updatedBy|updatedAt|removed/);
  });
});

describe('réduction aux éléments lus : identique à planningDays sur ces seuls éléments', () => {
  function seeded(seed: number) {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  it('échantillon à graine fixe : 60 tirages', () => {
    const rnd = seeded(20261108);
    const who = [undefined, 'Claire', 'Bob', 'Équipe', 'équipe', ' Claire '];
    const c = cals(team({ rhythm: SEVEN, closed: [day('2026-08-12'), day('2026-08-20', '2026-08-21')] }), [
      person('Claire', { off: [day('2026-08-13'), day('2026-08-24', '2026-08-25')], worked: [day('2026-08-12')] }),
      person('Équipe', { off: [day('2026-08-15')] }),
      person('équipe', { off: [day('2026-08-16', '2026-08-17', 'pm')] }),
    ]);
    for (let round = 0; round < 60; round++) {
      const items: Item[] = [];
      const n = 3 + Math.floor(rnd() * 7);
      for (let k = 0; k < n; k++) {
        const s = 1 + Math.floor(rnd() * 25);
        const e = s + Math.floor(rnd() * 8);
        const iso = (d: number) => `2026-08-${String(d).padStart(2, '0')}`;
        items.push(dated(`i${k}`, iso(s), iso(Math.min(e, 31)), who[Math.floor(rnd() * who.length)]));
      }
      const win = { from: '2026-08-01', to: '2026-08-31' };
      const all = planningDays({ calendars: c, def, items, typeKeys: TYPES, ...win });
      const readable = new Set(items.filter(() => rnd() < 0.5).map((i) => i.id));
      const reduced = reducePlanningDays(all, (id) => readable.has(id));
      const direct = planningDays({ calendars: c, def, items: items.filter((i) => readable.has(i.id)), typeKeys: TYPES, ...win });
      expect(reduced, `tirage ${round}`).toEqual(direct);
    }
  });
  it('aucun élément lu : ni ligne, ni calendrier', () => {
    const all = planningDays({ calendars: cals(null, [person('Claire', { off: [day('2026-08-13')] })]), def, items: [dated('1', '2026-08-10', '2026-08-14', 'Claire')], typeKeys: TYPES, from: '2026-08-01', to: '2026-08-31' });
    expect(reducePlanningDays(all, () => false)).toEqual({ from: '2026-08-01', to: '2026-08-31', calendars: [], rows: [] });
  });
});

describe('le calendrier des e2e (sept sur sept, fériés retirés pour y−1, y et y+1, J+1 et J+2 fermés) se lit pour chaque jour de la semaine', () => {
  const KEYS = frenchHolidays(2000).map((h) => h.key);
  const addDays = (iso: string, n: number) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
  const build = (today: string) => {
    const y = +today.slice(0, 4);
    return cals(team({ rhythm: SEVEN, closed: [day(addDays(today, 1), addDays(today, 2))], holidaysOff: [y - 1, y, y + 1].flatMap((year) => KEYS.map((key) => ({ year, key }))) }));
  };
  for (const today of ['2031-03-10', '2031-03-11', '2031-03-12', '2031-03-13', '2031-03-14', '2031-03-15', '2031-03-16', '2030-12-24', '2031-04-13']) {
    it(`J = ${today} : seuls J+1 et J+2 sont grisés sur 14 jours, jamais un férié ni un week-end`, () => {
      const spans = nonWorkingSpans(cal(build(today)), addDays(today, -3), addDays(today, 10));
      expect(spans).toEqual([day(addDays(today, 1), addDays(today, 2))]);
    });
  }
  it('sur un 25 décembre et un lundi de Pâques', () => {
    for (const today of ['2030-12-25', '2031-04-14']) expect(nonWorkingSpans(cal(build(today)), addDays(today, -3), addDays(today, 10))).toEqual([day(addDays(today, 1), addDays(today, 2))]);
  });
});

describe('gardes statiques', () => {
  it('aucune lecture de l’horloge ; timeline-scale n’importe que ./dates, ./workdays et ./workday-spans ; workday-spans ne contient aucun nom de T8', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-08T10:00:00Z'));
    const spans = readFileSync('src/core/domain/workday-spans.ts', 'utf8');
    const scale = readFileSync('src/core/domain/timeline-scale.ts', 'utf8');
    vi.useRealTimers();
    expect(spans.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')).not.toMatch(/new Date\(\)|Date\.now|performance\.now/);
    const imports = [...scale.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports.sort()).toEqual(['./dates', './workday-spans', './workdays'].sort());
    expect(spans).not.toMatch(/timeline-scale|card-groups|calendar-weeks|BoardSpreadSection|board-spread|board-columns-view|view-display-memory/);
  });
});
