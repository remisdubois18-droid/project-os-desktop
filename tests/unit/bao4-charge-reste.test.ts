/**
 * BAO-4 étape 2 (UC-18) — le reste à faire dans la charge du projet (`computeWorkload`, paramètre facultatif `remaining`, en fin de
 * signature) : un élément dont le reste est connu compte pour ce reste, réparti à partir du jour du serveur inclus (R-a) jusqu'à sa fin ; un élément en
 * retard garde son reste « non planifié », jamais reporté sur une date inventée ; le reste suit les parts de BAO-5. Sans le paramètre :
 * résultat inchangé. Semaines du lundi 5 et du lundi 12 octobre 2026 ; nombres écrits en dur.
 * Mutations visées : charge entière comptée malgré le reste, reste réparti depuis le début passé, reste d'un élément en retard reporté.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { computeWorkload, computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import { computeSharedWorkload } from '../../src/core/portfolio';
import { itemDates, lateItems, plannedByPerson, remainingByItem, summarize, type TimeEntry } from '../../src/core/timesheets';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.charge', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const workload = state.config!.workload!;
const stateOf = (category: string) => findWorkflow(def, 'action')!.states.find((s) => s.category === category)!.key;
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const people: PeopleDirectory = { people: [{ id: 'm', name: 'Marie Durand', aliases: [] }, { id: 'p', name: 'Paul Petit', aliases: [] }] };
/** Jour du serveur : mardi 6 octobre 2026 ; le reste se répartit à partir de ce jour, inclus (R-a). */
const TODAY = '2026-10-06';
const rest = (entries: [string, number][]) => ({ asOf: TODAY, byItem: new Map(entries) });
const W1 = '2026-10-05';
const W2 = '2026-10-12';
const cellsOf = (w: ReturnType<typeof computeWorkload>, name: string | null) => Object.fromEntries((w.resources.find((r) => r.resource === name)?.cells ?? []).map((c) => [c.period, c.load]));
const time = (itemId: string, quantity: number, over: Partial<TimeEntry> = {}): TimeEntry => ({ itemId, personId: 'm', day: '2026-10-05', quantity, unit: 'j', ...over });

describe('BAO-4 étape 2 — le reste à faire dans la charge', () => {
  it('10 j prévus, 4 j passés : 6 j restants comptés, et non la charge entière', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-16' });
    const core = summarize(def, workload, [a], [time(a.id, 4)], []);
    const w = computeWorkload(def, state, [a], {}, undefined, people, null, { asOf: TODAY, byItem: remainingByItem(core.rows) });
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 6]]);
    expect(cellsOf(w, 'Marie Durand')).toEqual({ [W2]: 6 });
    expect(w.resources[0]!.cells[0]!.contributions).toEqual([{ itemId: a.id, ref: a.ref, title: a.title, load: 6 }]);
  });

  it('le reste est réparti à partir du jour du serveur inclus jusqu’à la fin de l’élément, jamais sur les jours déjà passés', () => {
    // Du lundi 5 au vendredi 16 octobre : entière, la charge de 10 j tombe à 5 j par semaine. Le reste de 9 j part du mardi 6 (R-a) :
    // 4 jours de travail la première semaine, 5 la seconde → 4 j et 5 j.
    const a = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-05', echeance: '2026-10-16' });
    expect(cellsOf(computeWorkload(def, state, [a], {}, undefined, people), 'Marie Durand')).toEqual({ [W1]: 5, [W2]: 5 });
    expect(cellsOf(computeWorkload(def, state, [a], {}, undefined, people, null, rest([[a.id, 9]])), 'Marie Durand')).toEqual({ [W1]: 4, [W2]: 5 });
  });

  it('un élément qui commence plus tard garde son début : le reste n’est pas avancé à demain', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-12', echeance: '2026-10-16' });
    expect(cellsOf(computeWorkload(def, state, [a], {}, undefined, people, null, rest([[a.id, 6]])), 'Marie Durand')).toEqual({ [W2]: 6 });
  });

  it('élément en retard (fin passée) qui garde un reste : compté « non planifié », dit par une phrase, jamais reporté sur une date', () => {
    const late = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-09-28', echeance: '2026-10-02' });
    const yesterday = action({ responsable: 'Marie Durand', charge: 5, echeance: '2026-10-05' });
    const w = computeWorkload(def, state, [late, yesterday], {}, undefined, people, null, rest([[late.id, 6], [yesterday.id, 2]]));
    expect(w.periods).toEqual([]);
    expect(w.unscheduled).toEqual([
      // Mandat D-288, suites-v2 : chaque reste en retard porte la marque `late` (liste « non planifiée » seulement).
      { itemId: late.id, ref: late.ref, title: late.title, load: 6, late: true },
      { itemId: yesterday.id, ref: yesterday.ref, title: yesterday.title, load: 2, late: true },
    ]);
    expect(w.resources.map((r) => [r.resource, r.total, r.unscheduled])).toEqual([['Marie Durand', 8, 8]]);
    expect(w.explanations).toContain('2 éléments gardent un reste à faire alors que leur fin (ou leur seule date) est avant le 06/10/2026 : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir la rubrique « Temps », section « À replanifier ».');
    // Sans le paramètre (aucun jour du serveur), la règle d'avant : charge entière à sa période.
    expect(cellsOf(computeWorkload(def, state, [late], {}, undefined, people), 'Marie Durand')).toEqual({ '2026-09-28': 10 });
  });

  it('relecture m1 (D-264 q. 4) — tâche de 10 j finie le 2 octobre, sans aucun temps : « non planifié » dans la charge, et listée « À replanifier »', () => {
    const late = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-09-28', echeance: '2026-10-02' });
    const core = summarize(def, workload, [late], [], []);
    // Aucun temps, aucune réestimation : aucun reste « connu » ; le reste calculé est la charge saisie (10 j).
    expect(remainingByItem(core.rows).size).toBe(0);
    expect(core.rows[0]).toMatchObject({ itemId: late.id, status: 'open', actual: 0, remaining: 10 });
    const w = computeWorkload(def, state, [late], {}, undefined, people, null, { asOf: TODAY, byItem: remainingByItem(core.rows) });
    expect(w.periods).toEqual([]);
    expect(w.unscheduled).toEqual([{ itemId: late.id, ref: late.ref, title: late.title, load: 10, late: true }]);
    expect(w.resources.map((r) => [r.resource, r.total, r.unscheduled])).toEqual([['Marie Durand', 10, 10]]);
    expect(w.explanations).toContain('1 élément garde un reste à faire alors que sa fin (ou sa seule date) est avant le 06/10/2026 : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir la rubrique « Temps », section « À replanifier ».');
    // La section « À replanifier » liste le même élément (mêmes lignes du tableau, mêmes dates de la charge).
    const rows = core.rows.map((r) => ({ ...r, ...itemDates(def, workload, late) }));
    expect(lateItems(rows, TODAY).map((r) => r.itemId)).toEqual([late.id]);
    // Une tâche sans temps qui n'est pas en retard garde sa charge entière, début compris (rien d'autre ne change pour elle).
    const onTime = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-05', echeance: '2026-10-16' });
    expect(cellsOf(computeWorkload(def, state, [onTime], {}, undefined, people, null, rest([])), 'Marie Durand')).toEqual({ [W1]: 5, [W2]: 5 });
  });

  it('élément affecté à plusieurs personnes : le reste est réparti selon les parts — 10 j, 60 % et 40 %, 4 j passés → 3,6 j et 2,4 j', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-16' });
    const parts = new Map([[a.id, [{ resource: 'Marie Durand', percent: 60 }, { resource: 'Paul Petit', percent: 40 }]]]);
    const core = summarize(def, workload, [a], [time(a.id, 4)], []);
    const w = computeWorkload(def, state, [a], {}, undefined, people, parts, { asOf: TODAY, byItem: remainingByItem(core.rows) });
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([
      ['Marie Durand', 3.6],
      ['Paul Petit', 2.4],
    ]);
  });

  it('reste nul : l’élément ne compte plus ; reste réestimé sans prévu : il compte ; élément terminé ou annulé : la règle d’avant', () => {
    const spent = action({ responsable: 'Marie Durand', charge: 4, echeance: '2026-10-16' });
    const unplanned = action({ responsable: 'Paul Petit', echeance: '2026-10-16' });
    const cancelled = action({ responsable: 'Paul Petit', charge: 7, echeance: '2026-10-16' }, { state: stateOf('cancelled') });
    const w = computeWorkload(def, state, [spent, unplanned, cancelled], {}, undefined, people, null, rest([[spent.id, 0], [unplanned.id, 3], [cancelled.id, 7]]));
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Paul Petit', 3]]);
  });

  it('sans le paramètre, ou `null` : résultat identique à celui d’avant, phrase comprise', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-05', echeance: '2026-10-16' });
    const before = computeWorkload(def, state, [a], {}, undefined, people);
    expect(computeWorkload(def, state, [a], {}, undefined, people, null, null)).toEqual(before);
    expect(computeWorkloadDetailed(def, state, [a], {}, undefined, people, null, undefined).summary).toEqual(before);
    expect(before.explanations.some((e) => e.includes('pas de « reste à faire » calculé'))).toBe(true);
    // Avec le paramètre et aucun reste connu : mêmes nombres ; seule la phrase de la règle change.
    const none = computeWorkload(def, state, [a], {}, undefined, people, null, rest([]));
    expect({ ...none, explanations: [] }).toEqual({ ...before, explanations: [] });
    expect(none.explanations.some((e) => e.includes('pas de « reste à faire » calculé'))).toBe(false);
    expect(none.explanations).toContain(
      'Un élément non terminé qui a des temps passés, un reste à faire réestimé ou un « % achevé » compte pour son reste à faire. Ce reste (rubrique « Temps ») est réparti à partir du 06/10/2026 inclus jusqu’à la fin de l’élément. Le « % achevé » retire la part déjà faite : 10 jours faits à 80 % comptent pour 2, sauf si le reste a été réestimé dans la rubrique « Temps ». Les autres éléments non terminés comptent pour leur charge saisie, en entier. Éléments terminés et annulés exclus : la rubrique montre le travail qui reste à faire.',
    );
    // Jour du serveur illisible : le reste n'est pas appliqué (aucune date inventée).
    expect(computeWorkload(def, state, [a], {}, undefined, people, null, { asOf: 'demain', byItem: new Map([[a.id, 1]]) })).toEqual(before);
  });
});

describe('BAO-4 étape 2 — restes connus et prévu par personne (aides pures)', () => {
  it('`remainingByItem` : seulement les éléments ouverts qui ont des temps comptés ou un reste réestimé', () => {
    const withTime = action({ charge: 10 });
    const untouched = action({ charge: 10 });
    const reestimated = action({ charge: 10 });
    const done = action({ charge: 10 }, { state: stateOf('done') });
    const otherUnit = action({ charge: 10 });
    const noPlan = action({});
    const core = summarize(
      def,
      workload,
      [withTime, untouched, reestimated, done, otherUnit, noPlan],
      [time(withTime.id, 4), time(done.id, 4), time(otherUnit.id, 4, { unit: 'h' }), time(noPlan.id, 2)],
      [{ itemId: reestimated.id, remaining: 9, unit: 'j', estimatedAt: '2026-10-05T08:00:00.000Z', estimatedBy: 'Paul' }],
    );
    expect([...remainingByItem(core.rows)]).toEqual([
      [withTime.id, 6],
      [reestimated.id, 9],
    ]);
  });

  it('`plannedByPerson` : part × charge ; le reste des parts revient à la personne en charge ; sans affectation, tout le prévu est à elle', () => {
    expect(plannedByPerson(10, [{ personId: 'm', percent: 60 }, { personId: 'p', percent: 40 }], 'm')).toEqual([
      { personId: 'm', planned: 6 },
      { personId: 'p', planned: 4 },
    ]);
    expect(plannedByPerson(10, [{ personId: 'p', percent: 25 }], 'm')).toEqual([
      { personId: 'm', planned: 7.5 },
      { personId: 'p', planned: 2.5 },
    ]);
    expect(plannedByPerson(10, [], 'm')).toEqual([{ personId: 'm', planned: 10 }]);
    // Personne en charge hors liste, ou part d'une personne retirée : comptée sans personne, jamais perdue ni attribuée à une autre.
    expect(plannedByPerson(10, [{ personId: null, percent: 50 }], null)).toEqual([{ personId: null, planned: 10 }]);
    expect(plannedByPerson(null, [{ personId: 'm', percent: 60 }], 'm')).toEqual([]);
  });
});

describe('BAO-4 relance 6 (R5-D1 b) — la charge partagée du portefeuille reçoit le jour du serveur', () => {
  const project = { id: 'p', name: 'Alpha' } as unknown as Project;
  const late = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-09-28', echeance: '2026-10-02' });
  const soon = action({ responsable: 'Marie Durand', charge: 2, echeance: '2026-10-09' });
  const marie = (s: ReturnType<typeof computeSharedWorkload>) => s.groups[0]!.resources.find((r) => r.resource === 'Marie Durand')!;

  it('élément en retard sans aucun temps : « non planifié », comme dans l’onglet « Charge » (même cellule, même charge non planifiée)', () => {
    const shared = computeSharedWorkload([{ project, def, items: [late, soon] }], 'week', [], false, undefined, people, TODAY);
    const tab = computeWorkload(def, state, [late, soon], {}, undefined, people, null, { asOf: TODAY, byItem: new Map() });
    expect(marie(shared).cells.map((c) => [c.period, c.load])).toEqual([[W1, 2]]);
    expect(marie(shared).unscheduled).toBe(10);
    expect(cellsOf(tab, 'Marie Durand')).toEqual({ [W1]: 2 });
    expect(tab.resources[0]!.unscheduled).toBe(10);
    expect(shared.groups[0]!.unscheduled.map((c) => [c.itemId, c.load])).toEqual([[late.id, 10]]);
    expect(shared.explanations.join(' ')).toContain('avant le 06/10/2026 est compté « non planifié », comme dans la rubrique « Charge » du projet');
    expect(shared.explanations.join(' ')).toContain('un objet qui a des temps passés, un reste à faire réestimé ou un « % achevé » compte pour son reste à faire');
  });

  it('fin le jour même : planifiée ; sans le jour (absent, `null`, illisible) : résultat et phrases d’avant', () => {
    const today = action({ responsable: 'Marie Durand', charge: 3, echeance: TODAY });
    expect(marie(computeSharedWorkload([{ project, def, items: [today] }], 'week', [], false, undefined, people, TODAY)).cells.map((c) => [c.period, c.load])).toEqual([[W1, 3]]);
    const before = computeSharedWorkload([{ project, def, items: [late, soon] }], 'week', [], false, undefined, people);
    expect(marie(before).cells.map((c) => [c.period, c.load])).toEqual([['2026-09-28', 10], [W1, 2]]);
    expect(marie(before).unscheduled).toBe(0);
    expect(before.explanations.join(' ')).toContain('pas de « reste à faire » calculé');
    for (const asOf of [null, 'demain'] as const) expect(computeSharedWorkload([{ project, def, items: [late, soon] }], 'week', [], false, undefined, people, asOf)).toEqual(before);
  });
});
