/** Tableau du planning (D-555) : colonnes selon la largeur, saisies → plans d'écriture, marques des barres, « Pourquoi cette date ? ». */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { dateDrivers } from '../../src/core/domain/date-drivers';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { schedulingSummary, whyLines } from '../../src/renderer/features/projects/ItemSchedulingSection';
import { ganttTasks } from '../../src/renderer/features/projects/gantt/gantt-tasks';
import type { GanttRow } from '../../src/renderer/features/projects/gantt/gantt-model';
import { columnsFor, TABLE_DEFAULT, TABLE_MAX, TABLE_MIN } from '../../src/renderer/features/projects/views/PlanTable';
import { firstDates, HOURS_REFUSED, planDuration, planEndAt, planStartAt } from '../../src/renderer/features/projects/views/plan-table-edit';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = { itemTypes: [], objectTypes: [], types: [] } as unknown as MethodDefinition;
const type = { key: 'action', label: 'Action', roles: { start: 'debut', due: 'echeance' }, fields: [], traits: ['action'] };
for (const k of ['itemTypes', 'objectTypes', 'types']) (def as unknown as Record<string, unknown[]>)[k]!.push(type);
const item = (fields: Record<string, string>) => ({ id: 'a', typeKey: 'action', fields }) as unknown as Item;
/** Lundi 4 au vendredi 8 janvier 2027 : 5 jours de travail. */
const both = item({ debut: '2027-01-04', echeance: '2027-01-08' });
const span = { start: '2027-01-04', end: '2027-01-08' };
const due = item({ echeance: '2027-01-08' });
const dueSpan = { start: '2027-01-08', end: '2027-01-08' };

describe('colonnes', () => {
  it('peu d’abord, tout quand on élargit', () => {
    expect(columnsFor(TABLE_MIN)).toEqual([]);
    expect(columnsFor(TABLE_DEFAULT)).toEqual(['person', 'start', 'end']);
    expect(columnsFor(TABLE_MAX)).toEqual(['person', 'start', 'end', 'days', 'percent']);
  });
});

describe('saisies', () => {
  it('début : la durée en jours de travail est gardée ; un samedi compte à partir du lundi', () => {
    expect(planStartAt(def, both, span, '2027-01-07', week)).toMatchObject({ ok: true, fields: { debut: '2027-01-07', echeance: '2027-01-13' } });
    expect(planStartAt(def, both, span, '2027-01-09', week)).toMatchObject({ ok: true, fields: { debut: '2027-01-09', echeance: '2027-01-15' } });
    expect(planStartAt(def, both, span, '2027-01-07', null)).toMatchObject({ ok: true, fields: { echeance: '2027-01-11' } });
  });
  it('fin et durée : le début reste', () => {
    expect(planEndAt(def, both, span, '2027-01-12', false)).toMatchObject({ ok: true, fields: { echeance: '2027-01-12' } });
    expect(planEndAt(def, both, span, '2027-01-01', false)).toMatchObject({ ok: false });
    expect(planDuration(def, both, span, '7 j', week)).toMatchObject({ ok: true, fields: { echeance: '2027-01-12' } });
    expect(planDuration(def, both, span, '1', week)).toMatchObject({ ok: true, fields: { echeance: '2027-01-04' } });
    for (const bad of ['0', '-2', 'deux', '3 semaines', '9999']) expect(planDuration(def, both, span, bad, week)).toMatchObject({ ok: false });
    expect(planDuration(def, both, span, '3', null)).toMatchObject({ ok: false });
  });
  it('durée en demi-journées ou en heures (D-1368) : la fin ou le début prend la marque, et la durée entière l’ôte', () => {
    const halves = (from: Item, at: typeof span, text: string) => {
      const p = planDuration(def, from, at, text, week);
      return p.ok ? [p.start, p.end, p.halves?.after ?? null] : p.why;
    };
    // Lundi matin et une durée : la fin tombe à midi du dernier jour.
    expect(halves(both, span, '2,5')).toEqual(['2027-01-04', '2027-01-06', { start: false, end: true }]);
    expect(halves(both, span, '4 h')).toEqual(['2027-01-04', '2027-01-04', { start: false, end: true }]);
    expect(halves(both, span, '12 h')).toEqual(['2027-01-04', '2027-01-05', { start: false, end: true }]);
    // Commencée l'après-midi : une journée finit le lendemain à midi ; un jour et demi, le lendemain soir.
    const noon = { ...both, startHalf: true } as Item;
    expect(halves(noon, span, '1')).toEqual(['2027-01-04', '2027-01-05', { start: true, end: true }]);
    expect(halves(noon, span, '1,5')).toEqual(['2027-01-04', '2027-01-05', null]);
    expect(halves({ ...both, endHalf: true } as Item, span, '3')).toEqual(['2027-01-04', '2027-01-06', { start: false, end: false }]);
    // Échéance seule : la fin reste, le début prend la marque.
    expect(halves(due, dueSpan, '1,5')).toEqual(['2027-01-07', '2027-01-08', { start: true, end: false }]);
  });
  it('durée d’une personne qui ne travaille que l’après-midi ou que le matin (D-1368)', () => {
    const half = (part: 'am' | 'pm') => createWorkCalendar({ weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part }))] });
    const typed = (from: Item, at: typeof span, text: string, cal: ReturnType<typeof half>) => {
      const p = planDuration(def, from, at, text, cal);
      return p.ok ? [p.start, p.end, p.halves?.after ?? null] : p.why;
    };
    expect(typed(both, span, '0,5', half('pm'))).toEqual(['2027-01-04', '2027-01-04', { start: true, end: false }]);
    expect(typed(both, span, '1,5', half('pm'))).toEqual(['2027-01-04', '2027-01-05', { start: true, end: false }]);
    // Déjà commencée l'après-midi : un jour entier reprend la journée.
    expect(typed({ ...both, startHalf: true } as Item, span, '1', half('pm'))).toEqual(['2027-01-04', '2027-01-04', { start: false, end: false }]);
    expect(typed(due, dueSpan, '1,5', half('am'))).toEqual(['2027-01-07', '2027-01-08', { start: false, end: true }]);
    // Lundi matin puis mardi après-midi : un jour et demi depuis le lundi finirait hors de ses heures.
    const odd = createWorkCalendar({ weeks: [[{ day: 1, part: 'am' }, { day: 2, part: 'pm' }]] });
    expect(typed(both, span, '1,5', odd)).toBe(HOURS_REFUSED);
  });
  it('ramenée à un seul jour, une tâche à deux demi-journées le prend en entier', () => {
    const two = { ...both, startHalf: true, endHalf: true } as Item;
    expect(planEndAt(def, two, span, '2027-01-04', false)).toMatchObject({ ok: true, halves: { after: { start: false, end: false } } });
    expect(planEndAt(def, two, span, '2027-01-05', false)).not.toHaveProperty('halves');
    expect(planEndAt(def, { ...both, startHalf: true } as Item, span, '2027-01-04', false)).not.toHaveProperty('halves');
  });
  it('échéance seule : le début s’ajoute, la durée se compte en remontant', () => {
    expect(planStartAt(def, due, dueSpan, '2027-01-06', week)).toMatchObject({ ok: true, fields: { debut: '2027-01-06' }, end: '2027-01-08' });
    expect(planDuration(def, due, dueSpan, '3', week)).toMatchObject({ ok: true, fields: { debut: '2027-01-06' } });
    expect(planEndAt(def, due, dueSpan, '2027-01-12', false)).toMatchObject({ ok: true, fields: { echeance: '2027-01-12' } });
  });
  it('dates impossibles refusées ; premières dates d’un élément sans date', () => {
    for (const bad of ['2027-02-30', '1999-01-01', '3000-01-01', '']) expect(planStartAt(def, both, span, bad, week)).toMatchObject({ ok: false });
    expect(firstDates(def, 'action', '2027-01-09', week)).toEqual({ debut: '2027-01-11', echeance: '2027-01-11' });
    expect(firstDates(def, 'inconnu', '2027-01-09', week)).toBeNull();
  });
});

describe('marques des barres', () => {
  const row = (id: string, more: Partial<GanttRow> = {}): GanttRow => ({ id, ref: id, title: 'T', start: '2027-01-04', end: '2027-01-08', milestone: false, phase: false, category: 'todo', assignee: null, ...more });
  const marks = { dayPx: 10, today: '2027-01-11', blocked: new Map([['B', 'Bloquée']]), late: new Set(['B', 'L']), limits: new Map([['L', '2027-01-06']]) };
  const one = (r: GanttRow, cancelled: string[] = []) => ganttTasks({ rows: [r], cancelled: new Set(cancelled) }, new Map(), null, null, marks)[0]!;
  it('retard jusqu’à aujourd’hui, blocage, terminé, date limite dépassée, à la largeur du jour montrée', () => {
    expect(one(row('L'))).toMatchObject({ posLatePx: 30, posLimit: { left: 30, missed: true, day: '2027-01-06' }, posNarrow: true });
    expect(one(row('B'))).toMatchObject({ posBlocked: true, posLatePx: 30 });
    expect(one(row('D', { category: 'done' }))).toMatchObject({ posFinished: true });
    expect(Object.keys(one(row('B'), ['B'])).filter((k) => /Blocked|Late|Limit/.test(k))).toEqual([]);
  });
});

describe('« Pourquoi cette date ? »', () => {
  const pred = (ref: string, end: string) => ({ ref, title: 'Avant', span: { start: end, end, milestone: false }, type: 'fs' as const, lag: 0 });
  const t = { start: '2027-01-11', end: '2027-01-12', milestone: false };
  it('dit qui décide, la marge laissée, le lien non tenu, la contrainte et la date limite', () => {
    const s = { constraint: { type: 'fnlt' as const, date: '2027-01-11' }, deadline: '2027-01-11' };
    const lines = whyLines(dateDrivers({ span: t, scheduling: s, links: [pred('A-2', '2027-01-06'), pred('A-1', '2027-01-08'), pred('A-3', '2027-01-11')], calendar: week }), s);
    expect(lines).toEqual([
      'A-3 « Avant » demande 1 jour de travail de plus : ce lien n’est pas tenu.',
      'A-1 « Avant » décide de cette date.',
      'A-2 « Avant » laisse 2 jours de travail de marge.',
      'Finir au plus tard le 11/01/2027 : la tâche est placée trop tard.',
      'La fin prévue dépasse la date limite du 11/01/2027.',
    ]);
  });
  it('« fin → début » se compte sur les jours du prédécesseur ; un lien du parent est dit', () => {
    const s = { constraint: null, deadline: null };
    // Le prédécesseur ne travaille pas le vendredi 8 : du jeudi 7 au lundi 11, aucun jour de marge.
    const four = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
    const links = [{ ...pred('A-1', '2027-01-07'), calendar: four, via: 'A-9' }];
    expect(whyLines(dateDrivers({ span: t, scheduling: s, links, calendar: week }), s)).toEqual(['A-1 « Avant », par A-9, décide de cette date.']);
  });
  it('rien ne la retient : la date a été choisie', () => {
    const s = { constraint: null, deadline: null };
    expect(whyLines(dateDrivers({ span: t, scheduling: s, links: [], calendar: week }), s)).toEqual(['Aucun lien ni contrainte ne la retient : cette date a été choisie.']);
    expect(schedulingSummary({ constraint: { type: 'alap', date: null }, deadline: '2027-02-01' })).toBe('Le plus tard possible. Date limite : 01/02/2027.');
  });
});
