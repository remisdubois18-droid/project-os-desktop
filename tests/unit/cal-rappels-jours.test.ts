/**
 * CAL-e (D-132 (1), D-136 Q1/Q3/Q4 (a), D-162) — les rappels du projet, les rappels du tableau et les messages comptent en jours de travail.
 * Dates écrites en dur, aucune horloge. Août 2026 : jeudi 6, vendredi 7, samedi 8, dimanche 9, lundi 10 (le 15 août est un samedi, aucun férié
 * ne tombe entre le 3 et le 14). Compte de D-132 (1) : jours de travail du jour courant au jour d'échéance, les deux compris.
 * « En retard » reste une comparaison de dates ; « en retard de N jours » compte les jours de travail APRÈS l'échéance jusqu'à aujourd'hui compris
 * (aucun nombre avant le premier jour travaillé) ; une date n'est jamais déplacée.
 */
import { describe, expect, it } from 'vitest';
import { buildCommunicationContext } from '../../src/core/communications';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { calendarFor, type PersonCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { boardMethod_1_2_0, simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { boardCardItems, computeBoardCardReminders, type BoardCardProject } from '../../src/core/reminders/board-cards';
import { computeReminders, type ReminderLine, type ReminderProject } from '../../src/core/reminders/compute';
import { lineDueLabel } from '../../src/renderer/features/reminders/reminders-model';

const day = (d: number) => ({ day: d, part: 'day' as const });
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], ...over });
const closedTeam = (closed: ReturnType<typeof span>[]): WorkcalCalendars => ({ team: { rhythm: null, closed, worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], project: null });
const calOf = (c: WorkcalCalendars, today = '2026-08-06') => (who: string | null) => calendarFor(who, c, { asOf: today }).calendar;

let seq = 0;
function action(due: string | null, over: Partial<Item> = {}, fields: Item['fields'] = {}): Item {
  seq++;
  return {
    id: `id-${seq}`, projectId: 'p1', typeKey: 'action', ref: `A-${seq}`, title: `Action ${seq}`, state: 'a_faire',
    fields: { ...(due ? { echeance: due } : {}), ...fields }, phase: null, origin: { kind: 'manual' },
    createdAt: '2026-08-01T08:00:00.000Z', createdBy: 'Alex', updatedAt: '2026-08-01T08:00:00.000Z', updatedBy: 'Alex', rev: 1, deletedAt: null, ...over,
  } as Item;
}
const project = (items: Item[]): ReminderProject => ({ id: 'p1', name: 'Alpha', definition: simpleMethod_1_3_0 as MethodDefinition, items });
const lineOf = (r: ReturnType<typeof computeReminders>, group: string, it: Item): ReminderLine => r.groups.find((g) => g.key === group)!.lines.find((l) => l.itemId === it.id)!;
const groupOf = (r: ReturnType<typeof computeReminders>, it: Item) => r.groups.find((g) => g.lines.some((l) => l.itemId === it.id))?.key ?? null;

describe('CAL-e : « dans N jours » d’un rappel compte les jours de travail, les deux bornes comprises', () => {
  it('jeudi 6 pour le lundi 10 : 3 jours de travail (jeudi, vendredi, lundi), 4 jours du calendrier conservés pour l’écart', () => {
    const a = action('2026-08-10');
    const l = lineOf(computeReminders([project([a])], '2026-08-06'), 'soon', a);
    expect(l.days).toBe(4);
    expect(l.date).toBe('2026-08-10');
    expect(lineDueLabel(l)).toBe('dans 3 jours de travail');
  });
  it('vendredi 7 pour le lundi 10 : le prochain jour de travail, pas « demain » ; jeudi 6 pour vendredi 7 : « demain »', () => {
    const mon = action('2026-08-10');
    expect(lineDueLabel(lineOf(computeReminders([project([mon])], '2026-08-07'), 'soon', mon))).toBe('au prochain jour de travail');
    const fri = action('2026-08-07');
    expect(lineDueLabel(lineOf(computeReminders([project([fri])], '2026-08-06'), 'soon', fri))).toBe('demain');
  });
  it('samedi 8 pour le lundi 10 : le prochain jour de travail ; le jour d’échéance : « aujourd’hui »', () => {
    const mon = action('2026-08-10');
    expect(lineDueLabel(lineOf(computeReminders([project([mon])], '2026-08-08'), 'soon', mon))).toBe('au prochain jour de travail');
    expect(lineDueLabel(lineOf(computeReminders([project([mon])], '2026-08-10'), 'soon', mon))).toBe('aujourd’hui');
  });
  it('une échéance un jour non travaillé le dit, sans nombre ; la date n’est jamais déplacée', () => {
    const sat = action('2026-08-08');
    const l = lineOf(computeReminders([project([sat])], '2026-08-06'), 'soon', sat);
    expect(l.date).toBe('2026-08-08');
    expect(lineDueLabel(l)).toBe('tombe un jour non travaillé');
  });
  it('la fermeture de l’équipe vaut aussi : lundi 10 fermé, l’échéance du lundi 10 tombe un jour non travaillé', () => {
    const mon = action('2026-08-10');
    const r = computeReminders([project([mon])], '2026-08-06', calOf(closedTeam([span('2026-08-10')])));
    expect(lineDueLabel(lineOf(r, 'soon', mon))).toBe('tombe un jour non travaillé');
  });
});

describe('CAL-e : jours de qui (Q1) — la personne nommée responsable, sinon l’équipe', () => {
  const claire = person('Claire', { rhythm: { weeks: [[1, 2, 3, 4].map(day)], anchor: null } });
  const calendars: WorkcalCalendars = { team: null, people: [claire], project: null };
  it('Claire ne travaille pas le vendredi : jeudi 6 pour le lundi 10, 2 jours de travail pour elle, 3 pour l’équipe', () => {
    const forClaire = action('2026-08-10', {}, { responsable: 'Claire' });
    const forNobody = action('2026-08-10');
    const r = computeReminders([project([forClaire, forNobody])], '2026-08-06', calOf(calendars));
    expect(lineOf(r, 'soon', forClaire).work?.count).toBe(2);
    expect(lineOf(r, 'soon', forNobody).work?.count).toBe(3);
    expect(lineDueLabel(lineOf(r, 'soon', forClaire))).toBe('au prochain jour de travail');
  });
  it('un nom sans jours renseignés (prestataire) compte avec les jours de l’équipe', () => {
    const a = action('2026-08-10', {}, { responsable: 'Prestataire' });
    expect(lineOf(computeReminders([project([a])], '2026-08-06', calOf(calendars)), 'soon', a).work?.count).toBe(3);
  });
  it('une absence de la personne : vendredi 7 noté « ne travaille pas », l’échéance du vendredi 7 tombe un jour non travaillé pour elle', () => {
    const away: WorkcalCalendars = { team: null, people: [person('Claire', { off: [span('2026-08-07')] })], project: null };
    const a = action('2026-08-07', {}, { responsable: 'Claire' });
    expect(lineDueLabel(lineOf(computeReminders([project([a])], '2026-08-06', calOf(away)), 'soon', a))).toBe('tombe un jour non travaillé');
  });
});

describe('CAL-e : « en retard » inchangé, « en retard de N jours » en jours de travail (Q4 (a))', () => {
  it('l’état « en retard » est celui de la date : échéance vendredi 7, dimanche 9 → en retard, sans nombre (aucun jour travaillé depuis)', () => {
    const a = action('2026-08-07');
    const l = lineOf(computeReminders([project([a])], '2026-08-09'), 'overdue', a);
    expect(l.days).toBe(-2);
    expect(l.work?.count).toBe(0);
    expect(lineDueLabel(l)).toBe('en retard');
  });
  it('échéance vendredi 7 : lundi 10 → 1 jour de travail ; mardi 11 → 2 ; une semaine plus tard (vendredi 14) → 5', () => {
    const a = action('2026-08-07');
    const label = (today: string) => lineDueLabel(lineOf(computeReminders([project([a])], today), 'overdue', a));
    expect(label('2026-08-10')).toBe('en retard de 1 jour de travail');
    expect(label('2026-08-11')).toBe('en retard de 2 jours de travail');
    expect(label('2026-08-14')).toBe('en retard de 5 jours de travail');
  });
  it('les jours fermés de l’équipe ne comptent pas : lundi 10 fermé, mardi 11 → 1 jour de travail', () => {
    const a = action('2026-08-07');
    const r = computeReminders([project([a])], '2026-08-11', calOf(closedTeam([span('2026-08-10')])));
    expect(lineDueLabel(lineOf(r, 'overdue', a))).toBe('en retard de 1 jour de travail');
  });
  it('le groupe, le nombre et l’ordre ne dépendent pas du calendrier : une action en retard le reste', () => {
    const a = action('2026-08-07');
    const r = computeReminders([project([a])], '2026-08-09');
    expect(r.counts.overdue).toBe(1);
    expect(groupOf(r, a)).toBe('overdue');
  });
});

describe('CAL-e : les horizons sont des jours de travail', () => {
  it('échéances proches : aujourd’hui et les 3 jours de travail suivants — lundi 3 → jeudi 6 oui, vendredi 7 non', () => {
    const thu = action('2026-08-06');
    const fri = action('2026-08-07');
    const r = computeReminders([project([thu, fri])], '2026-08-03');
    expect(groupOf(r, thu)).toBe('soon');
    expect(groupOf(r, fri)).toBe(null);
  });
  it('jeudi 6 : le samedi 8, le lundi 10 et le mardi 11 sont proches (le week-end ne se compte pas), le mercredi 12 non', () => {
    const [sat, mon, tue, wed] = [action('2026-08-08'), action('2026-08-10'), action('2026-08-11'), action('2026-08-12')];
    const r = computeReminders([project([sat, mon, tue, wed])], '2026-08-06');
    expect([groupOf(r, sat), groupOf(r, mon), groupOf(r, tue), groupOf(r, wed)]).toEqual(['soon', 'soon', 'soon', null]);
  });
  it('jalons : proches comme les échéances, dépassés toujours', () => {
    const def = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
    def.objectTypes.push({ ...structuredClone(def.objectTypes.find((t) => t.key === 'reunion')!), key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }], roles: { date: 'date_jalon' } } as never);
    const mk = (d: string) => action(null, { typeKey: 'jalon', state: 'planifiee', ref: `J-${++seq}` }, { date_jalon: d });
    const [near, far, past] = [mk('2026-08-10'), mk('2026-08-12'), mk('2026-07-01')];
    const r = computeReminders([{ ...project([near, far, past]), definition: def }], '2026-08-06');
    expect([groupOf(r, near), groupOf(r, far), groupOf(r, past)]).toEqual(['milestones', null, 'milestones']);
  });
  it('réunions : aujourd’hui et le prochain jour de travail — vendredi 7 : le lundi 10 oui, le mardi 11 non', () => {
    const mk = (d: string) => action(null, { typeKey: 'reunion', state: 'planifiee', ref: `R-${++seq}` }, { date_reunion: d });
    const [mon, tue, fri] = [mk('2026-08-10'), mk('2026-08-11'), mk('2026-08-07')];
    const r = computeReminders([project([mon, tue, fri])], '2026-08-07');
    expect([groupOf(r, fri), groupOf(r, mon), groupOf(r, tue)]).toEqual(['meetings', 'meetings', null]);
  });
  it('une sortie de phase compte avec les jours de l’équipe', () => {
    const p = { ...project([]), phases: { current: 'p2', phases: [{ key: 'p2', label: 'Conception', status: 'active' as const, plannedEnd: '2026-08-10' }] } };
    const l = computeReminders([p], '2026-08-06').groups.find((g) => g.key === 'milestones')!.lines[0]!;
    expect(lineDueLabel(l)).toBe('dans 3 jours de travail');
  });
});

describe('CAL-e : sans calendrier lu (`null`), les nombres restent en jours du calendrier, et le disent', () => {
  it('aucune ligne ne porte de compte en jours de travail, l’étiquette reste « dans 3 jours » ; le lundi 10 (4 jours) n’est pas encore proche', () => {
    const a = action('2026-08-09');
    const mon = action('2026-08-10');
    const r = computeReminders([project([a, mon])], '2026-08-06', null);
    const l = lineOf(r, 'soon', a);
    expect(l.work).toBeUndefined();
    expect(lineDueLabel(l)).toBe('dans 3 jours');
    expect(groupOf(r, mon)).toBe(null);
  });
});

describe('CAL-e : cartes du tableau', () => {
  const def = boardMethod_1_2_0;
  const card = (date: string, who?: string): Item => ({ ...action(null, { typeKey: 'carte' }, { echeance: date, ...(who ? { responsable: who } : {}) }) });
  const proj = (items: Item[], extra: Partial<BoardCardProject> = {}): BoardCardProject => ({ id: 'p1', name: 'Tableau', definition: def, items: boardCardItems(def, items), doneIds: new Set(), ...extra });
  const soon = (items: Item[], today: string, lead: number, cal?: ReturnType<typeof calOf>) => computeBoardCardReminders([proj(items)], today, lead, cal).groups.find((g) => g.key === 'soon')!.lines.map((l) => l.itemId);

  it('« Me prévenir » compte des jours de travail : 3 jours avant, jeudi 6 → le mardi 11 est dedans (vendredi, lundi, mardi), le mercredi 12 non', () => {
    const [tue, wed] = [card('2026-08-11'), card('2026-08-12')];
    expect(soon([tue, wed], '2026-08-06', 3)).toEqual([tue.id]);
  });
  it('le jour même, le week-end ne retarde rien : vendredi 7, 1 jour avant → le lundi 10 est dedans, le mardi 11 non', () => {
    const [mon, tue] = [card('2026-08-10'), card('2026-08-11')];
    expect(soon([mon, tue], '2026-08-07', 1)).toEqual([mon.id]);
    expect(soon([mon, tue], '2026-08-07', 0)).toEqual([]);
  });
  it('en retard reste la règle de dates ; « en retard de N jours » compte les jours de travail', () => {
    const c = card('2026-08-07');
    const r = computeBoardCardReminders([proj([c])], '2026-08-10', 3);
    const l = r.groups.find((g) => g.key === 'overdue')!.lines[0]!;
    expect(l.days).toBe(-3);
    expect(lineDueLabel(l)).toBe('en retard de 1 jour de travail');
    expect(lineDueLabel(computeBoardCardReminders([proj([c])], '2026-08-09', 3).groups[0]!.lines[0]!)).toBe('en retard');
  });
  it('les jours de la personne responsable de la carte servent : Claire (lundi à jeudi) — vendredi 7 → 0 jour', () => {
    const claire: WorkcalCalendars = { team: null, people: [person('Claire', { rhythm: { weeks: [[1, 2, 3, 4].map(day)], anchor: null } })], project: null };
    const c = card('2026-08-06', 'Claire');
    const l = computeBoardCardReminders([proj([c])], '2026-08-10', 3, calOf(claire, '2026-08-10')).groups[0]!.lines[0]!;
    expect(lineDueLabel(l)).toBe('en retard de 1 jour de travail');
    const kept = boardCardItems(def, [c])[0]!;
    expect(kept.fields).toEqual({ echeance: '2026-08-06', responsable: 'Claire' });
  });
  it('une carte sans responsable ne garde que sa date (rien d’autre n’est lu)', () => {
    expect(boardCardItems(def, [card('2026-08-06')])[0]!.fields).toEqual({ echeance: '2026-08-06' });
  });
  it('les nombres de la notification (compte par groupe) sont ceux du centre : une seule fonction', () => {
    const c = card('2026-08-10');
    const r = computeBoardCardReminders([proj([c])], '2026-08-07', 3);
    expect(r.counts).toEqual({ overdue: 0, soon: 1 });
  });
});

describe('CAL-e : messages (communications)', () => {
  const make = (ref: string, due: string, who: string): Item => action(due, { ref, state: 'a_faire' }, { responsable: who }) as Item;
  const TODAY = '2026-08-11'; // mardi
  const items = [make('A-1', '2026-08-07', 'Alice'), make('A-2', '2026-08-08', 'Bob'), make('A-3', '2026-07-01', 'Alice')];
  const cockpit = computeCockpit(simpleMethod_1_3_0 as MethodDefinition, items, TODAY);
  const lines = (calendarOf?: ReturnType<typeof calOf>) => (buildCommunicationContext({ projectName: 'M', today: TODAY, author: null, cockpit, ...(calendarOf ? { calendarOf } : {}) }).retards as { items: string[] }).items;

  it('« N jours de travail de retard » : vendredi 7 → lundi 10 et mardi 11 = 2 ; samedi 8 → 2 ; 1er juillet → 28 (le 14 juillet, férié, ne compte pas)', () => {
    const l = lines();
    expect(l[0]).toContain('A-3');
    expect(l[0]).toContain('28 jours de travail de retard');
    expect(l.find((x) => x.startsWith('A-1'))).toContain('2 jours de travail de retard');
    expect(l.find((x) => x.startsWith('A-2'))).toContain('2 jours de travail de retard');
  });
  it('pas de nombre avant le premier jour travaillé : échéance dimanche, rappel le dimanche', () => {
    const sun = make('A-9', '2026-08-09', 'Cléo');
    const c = computeCockpit(simpleMethod_1_3_0 as MethodDefinition, [sun], '2026-08-09');
    const l = (buildCommunicationContext({ projectName: 'M', today: '2026-08-09', author: null, cockpit: c }).retards as { items: string[] }).items;
    expect(l).toEqual([]);
    const sat = make('A-8', '2026-08-08', 'Cléo');
    const c2 = computeCockpit(simpleMethod_1_3_0 as MethodDefinition, [sat], '2026-08-09');
    const l2 = (buildCommunicationContext({ projectName: 'M', today: '2026-08-09', author: null, cockpit: c2 }).retards as { items: string[] }).items;
    expect(l2[0]).toBe(`A-8 — ${sat.title} (échéance 08/08/2026 ; responsable : Cléo)`);
  });
  it('les jours du responsable servent : Alice ne travaille pas le lundi → 1 jour de travail pour l’échéance du vendredi 7', () => {
    const away: WorkcalCalendars = { team: null, people: [person('Alice', { off: [span('2026-08-10')] })], project: null };
    expect(lines(calOf(away, TODAY)).find((x) => x.startsWith('A-1'))).toContain('1 jour de travail de retard');
  });
  it('la date d’échéance est écrite telle quelle, jamais déplacée', () => {
    expect(lines().find((x) => x.startsWith('A-2'))).toContain('échéance 08/08/2026');
  });
});

