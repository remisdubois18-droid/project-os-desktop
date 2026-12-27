/** D-639 : nouvelle date de début d'une copie, « Terminé » lu pour « Terminée », dates d'import sans faux doute. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../src/core/domain/automation-dates';
import { firstPlannedDate, planProjectCopy, shiftProblem, START_INVALID, START_TOO_FAR, START_WITHOUT_DATE, type ProjectCopyInput, type SourceItem } from '../../src/core/domain/project-copy';
import { slashDateOrder } from '../../src/core/domain/values';
import { createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';
import { autoMatch } from '../../src/core/imports/convert';
import { simpleMethod } from '../../src/core/methods/builtin';

const def = simpleMethod as MethodDefinition;
const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const item = (id: string, echeance: string | null): SourceItem => ({ id, typeKey: 'action', title: id, fields: echeance ? { echeance } : {}, phase: null, ref: id, deletedAt: null });
const input = (items: SourceItem[], on: string): ProjectCopyInput => ({
  description: '', projectFields: [], projectValues: {}, types: def.objectTypes, phases: [], items, archivedItemIds: new Set(), labels: [], assignments: [], listsOf: new Map(), links: [], typeKeys: ['action'],
  dates: { mode: 'start', on }, workday: (iso) => isWorkday(week, iso),
});
const dates = (items: SourceItem[], on: string) => {
  const r = planProjectCopy(input(items, on));
  if (!r.ok) throw new Error(r.message);
  return r.plan.items.map((i) => i.fields.echeance);
};

describe('nouvelle date de début (D-639)', () => {
  // Lundi 4, vendredi 8, samedi 9 janvier 2027.
  const items = [item('a', '2027-01-04'), item('b', '2027-01-08'), item('c', '2027-01-09'), item('d', null)];
  it('la première date tombe le jour choisi ; un jour de travail reste un jour de travail', () => {
    // Mercredi 3 mars : le vendredi tomberait un dimanche, il passe au lundi ; le samedi voulu ici tombe où le décalage le mène.
    expect(dates(items, '2027-03-03')).toEqual(['2027-03-03', '2027-03-08', '2027-03-08', undefined]);
    expect(dates(items, '2027-03-01')).toEqual(['2027-03-01', '2027-03-05', '2027-03-06', undefined]);
  });
  it('un début poussé à un jour de travail entraîne son échéance, jamais passée derrière lui', () => {
    const start = startKeyOf(def.objectTypes.find((t) => t.key === 'action')!)!;
    // Vendredi 8 et samedi 9 janvier, recalés au samedi 13 mars : le début passe au lundi 15, l'échéance le suit.
    const one = { ...item('a', '2027-01-09'), fields: { ...item('a', '2027-01-09').fields, [start]: '2027-01-08' } };
    const r = planProjectCopy(input([one], '2027-03-13'));
    expect(r.ok && [r.plan.items[0]!.fields[start], r.plan.items[0]!.fields.echeance]).toEqual(['2027-03-15', '2027-03-15']);
  });
  it('la date d’un risque ne fait pas le début du projet', () => {
    const risk = def.objectTypes.find((t) => t.traits.includes('risk') && dueKeyOf(t))!;
    const review = { typeKey: risk.key, fields: { [dueKeyOf(risk)!]: '2026-12-01' } };
    expect(firstPlannedDate([review, ...items], def.objectTypes, [])).toBe('2027-01-04');
    expect(firstPlannedDate([review], def.objectTypes, [])).toBe('2026-12-01');
  });
  it('sans date, trop loin ou illisible : refus dit', () => {
    expect(planProjectCopy(input([item('d', null)], '2027-03-01'))).toEqual({ ok: false, message: START_WITHOUT_DATE });
    expect(planProjectCopy(input(items, '2050-03-01'))).toEqual({ ok: false, message: START_TOO_FAR });
    expect(shiftProblem({ mode: 'start', on: '' })).toBe(START_INVALID);
  });
  it('sans date d’élément, la première fin d’étape sert', () => {
    expect(firstPlannedDate([], def.objectTypes, [{ key: 'x', plannedEnd: '2027-05-01' }, { key: 'y', plannedEnd: '2027-04-01' }])).toBe('2027-04-01');
  });
});

describe('import (D-639)', () => {
  const states = ['À faire', 'En cours', 'Terminée', 'Annulée'].map((label, n) => ({ key: `s${n}`, label }));
  it('un statut se lit au genre et au nombre près', () => {
    expect(['Terminé', 'terminées', 'ANNULÉ', 'En cours', 'Terminaison'].map((v) => autoMatch(states, v))).toEqual(['s2', 's2', 's3', 's1', null]);
  });
  it('deux libellés au même accord : aucun n’est deviné', () => {
    expect(autoMatch([{ key: 'a', label: 'Validée' }, { key: 'b', label: 'Validées' }], 'Validé')).toBeNull();
    expect(autoMatch([{ key: 'a', label: 'Validée' }, { key: 'b', label: 'Validées' }], 'Validées')).toBe('b');
  });
  it('une date dit l’ordre du jour et du mois', () => {
    expect(['15/01/2027', '01/15/2027', '01/02/2027', '2027-01-15', '32/01/2027'].map(slashDateOrder)).toEqual(['day-first', 'month-first', null, null, null]);
  });
});
