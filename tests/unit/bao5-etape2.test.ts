/**
 * BAO-5 étape 2 (UC-21, UC-18 ; relance D-267) — noyau pur :
 *   (a) la charge partagée du portefeuille (`computeSharedWorkload`) répartit un élément affecté par part, comme l'onglet « Charge » ;
 *   (b) elle compte le reste à faire d'un élément qui en a un (demande D15 de BAO-4) ; ses phrases le disent ;
 *   (d) R-a3 : le coût total compte les éléments terminés, le coût restant ne les compte pas ; `includeDone` n'a plus d'effet.
 * Mardi 6 octobre 2026 ; nombres écrits en dur, jamais recalculés par la fonction essayée.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import { computeSharedWorkload } from '../../src/core/portfolio';
import { computeResourceCost } from '../../src/core/resources/cost';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao5.etape2', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const TODAY = '2026-10-06';
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const people: PeopleDirectory = { people: [{ id: 'm', name: 'Marie Durand', aliases: [] }, { id: 'p', name: 'Paul Petit', aliases: [] }] };
const alpha = { id: 'pa', name: 'Alpha' } as unknown as Project;
const beta = { id: 'pb', name: 'Beta' } as unknown as Project;
const SPLIT = [{ resource: 'Marie Durand', percent: 60 }, { resource: 'Paul Petit', percent: 40 }];

type Shared = ReturnType<typeof computeSharedWorkload>;
const sharedCells = (s: Shared, name: string | null) => {
  const r = s.groups[0]?.resources.find((x) => x.resource === name);
  return { cells: (r?.cells ?? []).filter((c) => c.load > 0).map((c) => [c.period, c.load, c.contributions.map((x) => [x.itemId, x.load])]), total: r?.total ?? 0, unscheduled: r?.unscheduled ?? 0 };
};
const tabCells = (w: ReturnType<typeof computeWorkload>, name: string | null) => {
  const r = w.resources.find((x) => x.resource === name);
  return { cells: (r?.cells ?? []).filter((c) => c.load > 0).map((c) => [c.period, c.load, c.contributions.map((x) => [x.itemId, x.load])]), total: r?.total ?? 0, unscheduled: r?.unscheduled ?? 0 };
};

describe('BAO-5 étape 2 (a) — affectations dans la charge partagée du portefeuille', () => {
  it('10 j à 60 % et 40 % : 6 j et 4 j, la même cellule que l’onglet « Charge »', () => {
    const it10 = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-09' });
    const assignments = new Map([[it10.id, SPLIT]]);
    const shared = computeSharedWorkload([{ project: alpha, def, items: [it10], assignments }], 'week', [], false, undefined, people, TODAY);
    const tab = computeWorkload(def, state, [it10], {}, undefined, people, assignments, { asOf: TODAY, byItem: new Map() });
    expect(sharedCells(shared, 'Marie Durand').total).toBe(6);
    expect(sharedCells(shared, 'Paul Petit').total).toBe(4);
    for (const name of ['Marie Durand', 'Paul Petit']) expect(sharedCells(shared, name)).toEqual(tabCells(tab, name));
  });

  it('les affectations d’un projet ne valent que pour lui ; sans affectation, ou sans le jour : résultat d’avant', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-09' });
    const b = action({ responsable: 'Paul Petit', charge: 2, echeance: '2026-10-09' });
    const shared = computeSharedWorkload(
      [{ project: alpha, def, items: [a], assignments: new Map([[a.id, SPLIT]]) }, { project: beta, def, items: [b], assignments: new Map([[b.id, [{ resource: 'Marie Durand', percent: 50 }]]]) }],
      'week',
      [],
      false,
      undefined,
      people,
      TODAY,
    );
    // Marie : 6 (Alpha) + 1 (Beta) ; Paul : 4 (Alpha) + 1 (Beta, le reste des 50 %).
    expect(shared.groups[0]!.resources.map((r) => [r.resource, r.total, r.byProject.map((p) => [p.projectName, p.total])])).toEqual([
      ['Marie Durand', 7, [['Alpha', 6], ['Beta', 1]]],
      ['Paul Petit', 5, [['Alpha', 4], ['Beta', 1]]],
    ]);
    const plain = computeSharedWorkload([{ project: alpha, def, items: [a] }], 'week', [], false, undefined, people, TODAY);
    expect(plain.groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 10]]);
    expect(computeSharedWorkload([{ project: alpha, def, items: [a], assignments: null, remaining: null }], 'week', [], false, undefined, people, TODAY)).toEqual(plain);
    // Sans le jour du serveur : les affectations comptent tout de même (elles ne dépendent d'aucun jour).
    const noDay = computeSharedWorkload([{ project: alpha, def, items: [a], assignments: new Map([[a.id, SPLIT]]) }], 'week', [], false, undefined, people);
    expect(noDay.groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 6], ['Paul Petit', 4]]);
  });
});

describe('BAO-5 étape 2 (b) — restes à faire dans la charge partagée (D15 de BAO-4)', () => {
  it('10 j saisis, reste connu 3 j : le portefeuille compte 3 j, la même cellule que l’onglet « Charge » ; réparti par part s’il est affecté', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-09' });
    const b = action({ responsable: 'Marie Durand', charge: 8, echeance: '2026-10-09' });
    const assignments = new Map([[b.id, SPLIT]]);
    const remaining = new Map([[a.id, 3], [b.id, 5]]);
    const shared = computeSharedWorkload([{ project: alpha, def, items: [a, b], assignments, remaining }], 'week', [], false, undefined, people, TODAY);
    const tab = computeWorkload(def, state, [a, b], {}, undefined, people, assignments, { asOf: TODAY, byItem: remaining });
    // Marie : 3 (reste de a) + 3 (60 % du reste 5 de b) ; Paul : 2 (40 % de 5).
    expect(sharedCells(shared, 'Marie Durand').total).toBe(6);
    expect(sharedCells(shared, 'Paul Petit').total).toBe(2);
    for (const name of ['Marie Durand', 'Paul Petit']) expect(sharedCells(shared, name)).toEqual(tabCells(tab, name));
  });

  it('sans le jour du serveur, aucun reste n’est appliqué (résultat d’avant) ; un reste d’un élément absent des entrées ne compte pas', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-09' });
    const remaining = new Map([[a.id, 3], ['autre', 99]]);
    const noDay = computeSharedWorkload([{ project: alpha, def, items: [a], remaining }], 'week', [], false, undefined, people);
    expect(noDay.groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 10]]);
    const shared = computeSharedWorkload([{ project: alpha, def, items: [a], remaining }], 'week', [], false, undefined, people, TODAY);
    expect(shared.groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 3]]);
    expect(JSON.stringify(shared)).not.toContain('99');
  });

  it('phrases : le portefeuille dit qu’il compte le reste à faire ; plus aucune phrase ne dit le contraire ; sans le jour, phrases d’avant', () => {
    const a = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-09' });
    const text = computeSharedWorkload([{ project: alpha, def, items: [a] }], 'week', [], false, undefined, people, TODAY).explanations.join(' ');
    expect(text).toContain('un objet qui a des temps passés ou un reste à faire réestimé (rubrique « Temps ») compte pour son reste à faire');
    expect(text).toContain('avant le 06/10/2026 est compté « non planifié », comme dans la rubrique « Charge » du projet');
    expect(text).toContain('Charge d’une cellule = somme des cellules affichées dans la rubrique « Charge » de chaque projet (mêmes arrondis au centième).');
    expect(text).not.toContain('ne sont pas repris ici');
    expect(text).not.toContain('le portefeuille sa charge saisie');
    const before = computeSharedWorkload([{ project: alpha, def, items: [a] }], 'week', [], false, undefined, people).explanations.join(' ');
    expect(before).toContain('Seule la charge saisie des objets non terminés compte, en entier (pas de « reste à faire » calculé) : objets terminés et annulés exclus.');
  });
});

describe('BAO-5 étape 2 (d) — R-a3 : coût total avec les terminés, coût restant sans', () => {
  const rates = [{ personId: 'm', amount: 100, currency: '€', unit: 'j' }, { personId: 'p', amount: 50, currency: '€', unit: 'j' }];
  const open = action({ responsable: 'Marie Durand', charge: 2 });
  const done = action({ responsable: 'Marie Durand', charge: 4 }, { state: 'terminee' });
  const shared = action({ responsable: 'Marie Durand', charge: 10 }, { state: 'terminee' });
  const cancelled = action({ responsable: 'Marie Durand', charge: 8 }, { state: 'annulee' });
  const parts = new Map([[shared.id, [{ personId: 'p', percent: 40 }]]]);
  const withDone = (includeDone: boolean): MethodDefinition => {
    const d: MethodDefinition = structuredClone(def);
    (d.modules!.finance as { workload: { includeDone?: boolean } }).workload.includeDone = includeDone;
    return d;
  };

  for (const includeDone of [false, true]) {
    it(`méthode ${includeDone ? 'qui coche' : 'qui ne coche pas'} « compter les terminés » : mêmes nombres (la case n’a plus d’effet)`, () => {
      const d = withDone(includeDone);
      const c = computeResourceCost(d, resolveFinanceConfig(d), [open, done, shared, cancelled], { people, parts, rates, today: '2026-12-30' });
      // Total : 2 + 4 + 10 = 16 j ; Marie 2 + 4 + 6 = 12 j × 100 € ; Paul 4 j × 50 €. Restant : le seul élément ouvert, 2 j × 100 €.
      expect(c.total).toEqual({ load: 16, cost: 1400, unratedLoad: 0 });
      expect(c.remaining).toEqual({ load: 2, cost: 200, unratedLoad: 0 });
      expect(c.people.map((p) => [p.name, p.load, p.cost, p.remaining])).toEqual([
        ['Marie Durand', 12, 1200, { load: 2, cost: 200, unratedLoad: 0 }],
        ['Paul Petit', 4, 200, { load: 0, cost: 0, unratedLoad: 0 }],
      ]);
      // Par élément : terminés compris, annulé jamais rendu ; chaque ligne rendue entre dans le coût total.
      expect(c.items.map((i) => [i.itemId, i.load, i.cost, i.done, i.counted])).toEqual([
        [open.id, 2, 200, false, true],
        [done.id, 4, 400, true, true],
        [shared.id, 10, 800, true, true],
      ]);
      const text = c.explanations.join(' ');
      expect(text).toContain('Coût total : éléments terminés compris ; coût restant : éléments non terminés seulement ; éléments annulés exclus des deux.');
      expect(text).not.toContain('réglage de la méthode');
      expect(text).not.toContain('comme la charge');
    });
  }

  it('méthode sans charge configurée : coût restant nul, comme le total', () => {
    const bare: MethodDefinition = { ...simpleMethod, key: 'test.bao5.etape2.nue', version: '1.0.0' };
    expect(computeResourceCost(bare, resolveFinanceConfig(bare), [open], { people, parts: new Map(), rates, today: '2026-12-30' })).toMatchObject({ configured: false, total: { load: 0, cost: 0, unratedLoad: 0 }, remaining: { load: 0, cost: 0, unratedLoad: 0 } });
  });
});
