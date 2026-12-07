/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e, L4.9-a) — dette de charge visible, règles pures.
 *
 * Recette du mandat (extension C) : capacité partagée 4 j par semaine, 3 j déjà prévus cette semaine, 2 j en retard (fin passée,
 * reste « non planifié ») → « 1 j disponible sur le plan » ET « 2 j à replanifier », lus sur la même ligne de la personne.
 * - `late` : le reste en retard est distingué de la charge sans date, dans la contribution (liste) et par ressource (total) ;
 * - `available` : capacité de la période moins charge (une seule règle, `periodAvailable`), par cellule, dans l'onglet « Charge »
 *   (enveloppe du projet = sa capacité existante, R-12) comme dans la charge partagée (capacité partagée) ;
 * - `current` : la période qui contient le jour du serveur, même sans charge cette semaine-là.
 * Sans le jour du serveur : ni retard ni période courante (résultat d'avant).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { SharedCapacity } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWorkload, computeWorkloadDetailed, isOverload, periodAvailable, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-1.dette', version: '1.0.0' });
const state = resolveFinanceConfig(def);
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'pa', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const alpha = { id: 'pa', name: 'Alpha' } as unknown as Project;
const beta = { id: 'pb', name: 'Beta' } as unknown as Project;
/** Mercredi 9 décembre 2026 : semaine du lundi 7 au dimanche 13, sans jour férié. */
const TODAY = '2026-12-09';
const WEEK = '2026-12-07';
const cap = (capacity: number, resource = 'Claire'): SharedCapacity[] => [{ resource, unit: 'j', period: 'week', capacity, updatedAt: '', updatedBy: '' }];
const claireOf = (s: ReturnType<typeof computeSharedWorkload>) => s.groups[0]!.resources.find((r) => r.resource === 'Claire')!;

const prevu = action({ responsable: 'Claire', charge: 3, echeance: TODAY }, { title: 'Câblage' });
const retard = action({ responsable: 'Claire', charge: 2, echeance: '2026-11-27' }, { title: 'Ancien' });
const sansDate = action({ responsable: 'Claire', charge: 1.5 }, { title: 'Sans date' });

describe('mandat-l4-1 — recette de l’extension C : 1 j disponible sur le plan ET 2 j à replanifier', () => {
  it('4 j de capacité partagée, 3 j prévus cette semaine, 2 j en retard : disponible 1 j, retard 2 j, sur la même ressource', () => {
    const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard] }], 'week', cap(4), false, undefined, null, TODAY);
    const claire = claireOf(s);
    expect(claire.current).toEqual({ label: 'Semaine du 07/12/2026', load: 3, capacity: 4, available: 1 });
    expect(claire.late).toBe(2);
    expect(claire.unscheduled).toBe(2);
    expect(claire.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 3, overload: false, available: 1 });
    // La liste dit, élément par élément, ce qui est en retard (à replanifier).
    expect(s.groups[0]!.unscheduled).toEqual([{ projectId: 'pa', projectName: 'Alpha', itemId: retard.id, ref: retard.ref, title: 'Ancien', load: 2, late: true }]);
  });

  it('le reste en retard est séparé de la charge sans date : 2 j en retard, 1,5 j sans date (non planifiée 3,5 j)', () => {
    const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard, sansDate] }], 'week', cap(4), false, undefined, null, TODAY);
    const claire = claireOf(s);
    expect(claire.unscheduled).toBe(3.5);
    expect(claire.late).toBe(2);
    const list = s.groups[0]!.unscheduled;
    expect(list.filter((x) => x.late).map((x) => x.title)).toEqual(['Ancien']);
    expect(list.filter((x) => !x.late).map((x) => x.title)).toEqual(['Sans date']);
    expect(list.find((x) => x.title === 'Sans date')).not.toHaveProperty('late');
  });

  it('sans charge cette semaine : la période courante est dite quand même (capacité entière disponible)', () => {
    const s = computeSharedWorkload([{ project: alpha, def, items: [retard] }], 'week', cap(4), false, undefined, null, TODAY);
    expect(claireOf(s).current).toEqual({ label: 'Semaine du 07/12/2026', load: 0, capacity: 4, available: 4 });
    expect(claireOf(s).late).toBe(2);
  });

  it('capacité partagée non saisie : disponible non calculé (null), le retard reste dit', () => {
    const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard] }], 'week', [], false, undefined, null, TODAY);
    expect(claireOf(s).current).toEqual({ label: 'Semaine du 07/12/2026', load: 3, capacity: null, available: null });
    expect(claireOf(s).cells[0]).not.toHaveProperty('available');
    expect(claireOf(s).late).toBe(2);
  });

  it('deux projets (L4.9-a) : 3 j + 2 j pour 4 j → surcharge de 1 j, disponible −1 ; le détail reste par projet', () => {
    const autre = action({ responsable: 'Claire', charge: 2, echeance: TODAY }, { projectId: 'pb', title: 'Recette' });
    const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard] }, { project: beta, def, items: [autre] }], 'week', cap(4), false, undefined, null, TODAY);
    const claire = claireOf(s);
    expect(claire.current).toMatchObject({ load: 5, capacity: 4, available: -1 });
    expect(claire.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 5, overload: true, available: -1 });
    expect(claire.byProject.map((p) => [p.projectName, p.total])).toEqual([['Alpha', 5], ['Beta', 2]]);
    expect(s.alerts.map((a) => a.message)).toEqual(['Surcharge : Claire — Semaine du 07/12/2026 : 5 j sur 2 projets pour une capacité partagée de 4 j (dépassement de 1 j).']);
  });

  it('sans le jour du serveur (absent, null, illisible) : ni retard, ni période courante — résultat d’avant', () => {
    for (const asOf of [undefined, null, 'demain'] as const) {
      const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard] }], 'week', cap(4), false, undefined, null, asOf);
      const claire = claireOf(s);
      expect(claire).not.toHaveProperty('current');
      expect(claire).not.toHaveProperty('late');
      expect(claire.unscheduled).toBe(0);
      expect(JSON.stringify(s)).not.toContain('"late"');
    }
  });

  it('capacité réduite par un jour férié : disponible = capacité de la période (réduite) − charge', () => {
    // Semaine du 21 décembre 2026 : vendredi 25 férié → 4 j saisis, 3,2 j pour la période (lundi à vendredi hors fériés).
    const noel = action({ responsable: 'Claire', charge: 1, echeance: '2026-12-22' });
    const s = computeSharedWorkload([{ project: alpha, def, items: [noel] }], 'week', cap(4), false, undefined, null, '2026-12-22');
    expect(claireOf(s).current).toMatchObject({ label: 'Semaine du 21/12/2026', load: 1 });
    const current = claireOf(s).current!;
    expect(current.capacity).toBeLessThan(4);
    expect(current.available).toBe(Math.round((current.capacity! - 1) * 100) / 100);
  });
});

describe('mandat-l4-1 — onglet « Charge » du projet : l’enveloppe du projet (sa capacité, R-12) et son disponible', () => {
  it('capacité du projet 2 j, 3 j prévus : disponible −1 dans la cellule ; retard marqué sur la ressource et dans la liste', () => {
    const w = computeWorkload(def, state, [prevu, retard, sansDate], { Claire: 2 }, undefined, null, null, { asOf: TODAY, byItem: new Map() });
    const claire = w.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 3, overload: true, available: -1 });
    expect(claire.late).toBe(2);
    expect(claire.unscheduled).toBe(3.5);
    // Mandat D-288, suites-v2 : la liste de l'onglet marque l'élément en retard (`late`, ajout seul) ; la charge sans date garde sa forme.
    expect(w.unscheduled.map((x) => Object.keys(x).sort())).toEqual([['itemId', 'late', 'load', 'ref', 'title'], ['itemId', 'load', 'ref', 'title']]);
    expect(w.unscheduled.map((x) => [x.itemId, x.late ?? false])).toEqual([[retard.id, true], [sansDate.id, false]]);
    expect([...computeWorkloadDetailed(def, state, [prevu, retard, sansDate], { Claire: 2 }, undefined, null, null, { asOf: TODAY, byItem: new Map() }).lateItems]).toEqual([retard.id]);
  });

  it('parts d’affectation (BAO-5) : le retard se répartit par part, comme la charge', () => {
    const w = computeWorkload(def, state, [retard], {}, undefined, null, new Map([[retard.id, [{ resource: 'Paul', percent: 50 }]]]), { asOf: TODAY, byItem: new Map() });
    expect(w.resources.map((r) => [r.resource, r.late ?? 0, r.unscheduled])).toEqual([['Claire', 1, 1], ['Paul', 1, 1]]);
  });
});

describe('mandat-l4-1 — une seule règle du disponible, cohérente avec la surcharge', () => {
  it('`periodAvailable` : capacité − charge, arrondie au centième ; null sans capacité ; négatif ⇔ surcharge', () => {
    expect(periodAvailable(3, 4)).toBe(1);
    expect(periodAvailable(0, 4)).toBe(4);
    expect(periodAvailable(5, 4)).toBe(-1);
    expect(periodAvailable(4, 4)).toBe(0);
    expect(periodAvailable(1.1, 3.2)).toBe(2.1);
    // Différences inexactes en virgule flottante (4,01 − 4 = 0,00999…) : l'arrondi au centième est essentiel.
    expect(periodAvailable(4, 4.01)).toBe(0.01);
    expect(periodAvailable(0.1, 0.3)).toBe(0.2);
    expect(periodAvailable(3, null)).toBeNull();
    for (const [load, capacity] of [[3, 4], [4, 4], [4.01, 4], [0, 0], [0.5, 0]] as const) expect(periodAvailable(load, capacity)! < 0).toBe(isOverload(load, capacity));
  });
});
