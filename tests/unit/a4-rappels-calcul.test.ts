/**
 * A4 — rappels (UC-15, UC-20, UC-29, UC-16, UC-42) : calcul pur des rappels du jour. Retards et décisions viennent de
 * `computeCockpit` (aucune seconde règle de retard) ; échéances proches, jalons et réunions s'y ajoutent ; un élément
 * n'apparaît qu'une fois, dans le premier groupe qui le concerne.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { SOON_DAYS, computeReminders, type ReminderProject } from '../../src/core/reminders/compute';

const today = '2026-10-28';

/** Méthode simple + un type « jalon » (trait `milestone`, date par le rôle `date`). */
const definition: MethodDefinition = (() => {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  const meeting = d.objectTypes.find((t) => t.key === 'reunion')!;
  d.objectTypes.push({
    ...structuredClone(meeting),
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }],
    roles: { date: 'date_jalon' },
  } as never);
  return d;
})();

let n = 0;
function item(typeKey: string, fields: Item['fields'], over: Partial<Item> = {}): Item {
  n++;
  const prefix = { action: 'A', decision: 'D', reunion: 'R', jalon: 'J' }[typeKey] ?? 'X';
  const state = { action: 'a_faire', decision: 'a_instruire', reunion: 'planifiee', jalon: 'planifiee' }[typeKey] ?? null;
  return {
    id: `id-${n}`,
    projectId: 'p1',
    typeKey,
    ref: `${prefix}-${n}`,
    title: `Titre ${prefix}-${n}`,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    deletedAt: null,
    ...over,
  };
}
const action = (due: string | null, over: Partial<Item> = {}) => item('action', due ? { echeance: due } : {}, over);
const project = (items: Item[], over: Partial<ReminderProject> = {}): ReminderProject => ({ id: 'p1', name: 'Alpha', definition, items, ...over });
const refs = (r: ReturnType<typeof computeReminders>, key: keyof ReturnType<typeof computeReminders>['counts']) => r.groups.find((g) => g.key === key)!.lines.map((l) => l.ref);

describe('retards', () => {
  it('tous les types ouverts dont l’échéance est passée ; terminé et annulé exclus', () => {
    const late = action(addDays(today, -3));
    const lateDecision = item('decision', {}, { fields: {} });
    const done = action(addDays(today, -3), { state: 'terminee' });
    const cancelled = action(addDays(today, -3), { state: 'annulee' });
    const r = computeReminders([project([late, done, cancelled, lateDecision])], today);
    expect(refs(r, 'overdue')).toEqual([late.ref]);
    expect(r.groups.find((g) => g.key === 'overdue')!.lines[0]).toMatchObject({ days: -3, date: addDays(today, -3), projectName: 'Alpha', itemId: late.id });
  });
});

describe('échéances proches : aujourd’hui et les 3 jours de travail suivants (CAL-e)', () => {
  it('horizon de 3 jours de travail après aujourd’hui (mercredi 28 octobre 2026) : jeudi, vendredi et lundi dedans, mardi 3 novembre dehors', () => {
    expect(SOON_DAYS).toBe(3);
    const items = ['2026-10-28', '2026-10-29', '2026-11-02', '2026-11-03', '2026-11-13'].map((d) => action(d));
    const r = computeReminders([project(items)], today);
    expect(refs(r, 'soon')).toEqual(items.slice(0, 3).map((i) => i.ref));
    expect(refs(r, 'overdue')).toEqual([]);
  });
  it('passe la fin de mois et d’année', () => {
    const t = '2026-12-30';
    const a = action('2027-01-05'); // 31 décembre, (1er janvier férié), 4 et 5 janvier : 3 jours de travail après aujourd’hui
    const b = action('2027-01-06');
    const r = computeReminders([project([a, b])], t);
    expect(refs(r, 'soon')).toEqual([a.ref]);
    const m = computeReminders([project([action('2026-11-01')])], '2026-10-30');
    expect(m.counts.soon).toBe(1);
  });
});

describe('jalons', () => {
  it('élément de trait jalon : proche ou dépassé ; lointain exclu', () => {
    const proche = item('jalon', { date_jalon: addDays(today, 2) });
    const lointain = item('jalon', { date_jalon: addDays(today, 30) });
    const r = computeReminders([project([proche, lointain])], today);
    expect(refs(r, 'milestones')).toEqual([proche.ref]);
  });
  it('sortie de la phase courante dépassée ou proche ; plannedEnd absent : rien', () => {
    const phases = (plannedEnd: string | null) => ({
      current: 'p2',
      milestoneLabel: 'Jalon de conception',
      phases: [
        { key: 'p1', label: 'Cadrage', status: 'passed' as const, plannedEnd: addDays(today, -40) },
        { key: 'p2', label: 'Conception', status: 'active' as const, plannedEnd },
      ],
    });
    const late = computeReminders([project([], { phases: phases(addDays(today, -2)) })], today);
    expect(late.counts.milestones).toBe(1);
    expect(late.groups.find((g) => g.key === 'milestones')!.lines[0]).toMatchObject({ itemId: null, phaseKey: 'p2', days: -2, title: 'Sortie de l’étape « Conception »' });
    // Borne exacte en jours de travail (mercredi 28 octobre) : lundi 2 novembre = 3 jours, dedans ; mardi 3 = 4 jours, dehors (D-163).
    expect(computeReminders([project([], { phases: phases('2026-11-02') })], today).counts.milestones).toBe(1);
    expect(computeReminders([project([], { phases: phases('2026-11-03') })], today).counts.milestones).toBe(0);
    expect(computeReminders([project([], { phases: phases(null) })], today).counts.milestones).toBe(0);
  });
});

describe('réunions', () => {
  it('aujourd’hui et demain ; passée, lointaine, terminée ou annulée exclues', () => {
    const aujourdhui = item('reunion', { date_reunion: today });
    const demain = item('reunion', { date_reunion: addDays(today, 1) });
    const apres = item('reunion', { date_reunion: addDays(today, 2) });
    const tenue = item('reunion', { date_reunion: today }, { state: 'tenue' });
    const annulee = item('reunion', { date_reunion: today }, { state: 'annulee' });
    const r = computeReminders([project([aujourdhui, demain, apres, tenue, annulee])], today);
    expect(refs(r, 'meetings')).toEqual([aujourdhui.ref, demain.ref]);
  });
});

describe('décisions attendues', () => {
  it('décision ouverte comptée, prise exclue', () => {
    const open = item('decision', {});
    const prise = item('decision', {}, { state: 'prise' });
    const r = computeReminders([project([open, prise])], today);
    expect(refs(r, 'decisions')).toEqual([open.ref]);
  });
});

describe('un élément = un groupe, ordre, exclusions', () => {
  it('une décision en retard n’est comptée qu’une fois (retard) ; une décision proche : échéance proche', () => {
    const d1 = item('decision', { date_decision: addDays(today, -1) });
    const lateAction = action(addDays(today, -1));
    const r = computeReminders([project([d1, lateAction])], today);
    const all = r.groups.flatMap((g) => g.lines.map((l) => l.itemId));
    expect(new Set(all).size).toBe(all.length);
    expect(r.total).toBe(all.length);
  });
  it('ordre : date puis référence ; groupes dans l’ordre retard, jalons, réunions, échéances proches, décisions', () => {
    const a = action(addDays(today, -1));
    const b = action(addDays(today, -5));
    const c = action(addDays(today, -1));
    const r = computeReminders([project([a, b, c])], today);
    expect(refs(r, 'overdue')).toEqual([b.ref, a.ref, c.ref]);
    expect(r.groups.map((g) => g.key)).toEqual(['overdue', 'milestones', 'meetings', 'soon', 'decisions', 'modules']);
  });
  it('supprimé exclu puis, restauré, de nouveau compté', () => {
    const late = action(addDays(today, -3));
    expect(computeReminders([project([{ ...late, deletedAt: '2026-10-27T10:00:00.000Z' }])], today).total).toBe(0);
    expect(computeReminders([project([{ ...late, deletedAt: null }])], today).total).toBe(1);
  });
  it('copie partielle ignorée ; projet sans date : rien', () => {
    const late = action(addDays(today, -3));
    expect(computeReminders([project([late], { copy: true })], today).total).toBe(0);
    expect(computeReminders([project([{ ...late, copy: true }])], today).total).toBe(0);
    expect(computeReminders([project([action(null), item('reunion', {})])], today).total).toBe(0);
  });
  it('plusieurs projets : chaque ligne nomme son projet ; chaque nombre égale le nombre de lignes', () => {
    const a = action(addDays(today, -1), { projectId: 'p1' });
    const b = action(addDays(today, 1), { projectId: 'p2' });
    const r = computeReminders([project([a]), project([b], { id: 'p2', name: 'Beta' })], today);
    expect(r.groups.flatMap((g) => g.lines.map((l) => l.projectName)).sort()).toEqual(['Alpha', 'Beta']);
    for (const g of r.groups) expect(r.counts[g.key]).toBe(g.lines.length);
    expect(r.total).toBe(Object.values(r.counts).reduce((x, y) => x + y, 0));
  });
});
