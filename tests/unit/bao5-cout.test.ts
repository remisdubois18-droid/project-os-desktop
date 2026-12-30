/**
 * BAO-5 (UC-18) — coût prévu des ressources : aide pure `src/core/resources/cost.ts` (charge × part × taux appliqué). Domaine pur :
 * aucune base, aucune horloge ; nombres écrits en dur, jamais recalculés par la fonction essayée.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import { computeResourceCost, type CostParts } from '../../src/core/resources/cost';
import type { StoredRate } from '../../src/core/resources';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao5', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey: 'action',
    ref: `A-${seq}`,
    title: `Élément ${seq}`,
    state: 'a_faire',
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...over,
  } as unknown as Item;
}

const people: PeopleDirectory = {
  people: [
    { id: 'marie', name: 'Marie Durand', aliases: ['M. Durand'] },
    { id: 'paul', name: 'Paul Petit', aliases: [] },
  ],
};
const rate = (personId: string, amount: number, unit = 'j', currency = '€'): StoredRate => ({ personId, amount, currency, unit });
const parts = (entries: Record<string, { personId: string | null; percent: number }[]>): CostParts => new Map(Object.entries(entries));
const cost = (items: Item[], rates: StoredRate[], p: CostParts = new Map()) => computeResourceCost(def, state, items, { people, parts: p, rates, today: '2026-12-30' });
const byId = (c: ReturnType<typeof cost>, id: string | null) => c.people.find((x) => x.personId === id && (id !== null || x.name === null));

describe('BAO-5 — coût prévu : charge × part × taux appliqué', () => {
  it('sans affectation : la charge entière au taux de la personne du champ « personne » (nom ou autre écriture)', () => {
    const c = cost([action({ responsable: 'Marie Durand', charge: 10 }), action({ responsable: 'M. Durand', charge: 2 })], [rate('marie', 450)]);
    expect(c.configured).toBe(true);
    expect([c.unit, c.currency]).toEqual(['j', '€']);
    expect(byId(c, 'marie')).toMatchObject({ name: 'Marie Durand', load: 12, cost: 5400, unratedLoad: 0, rate: { amount: 450, currency: '€', unit: 'j' } });
    expect(c.total).toEqual({ load: 12, cost: 5400, unratedLoad: 0 });
  });

  it('deux personnes à 60 % et 40 % : 10 j → 6 j × 450 € et 4 j × 300 € (jamais la charge entière à chacune)', () => {
    const it10 = action({ responsable: 'Marie Durand', charge: 10 });
    const c = cost([it10], [rate('marie', 450), rate('paul', 300)], parts({ [it10.id]: [{ personId: 'marie', percent: 60 }, { personId: 'paul', percent: 40 }] }));
    expect(byId(c, 'marie')).toMatchObject({ load: 6, cost: 2700 });
    expect(byId(c, 'paul')).toMatchObject({ load: 4, cost: 1200 });
    expect(c.total).toEqual({ load: 10, cost: 3900, unratedLoad: 0 });
    expect(c.items[0]).toMatchObject({ itemId: it10.id, load: 10, cost: 3900, unratedLoad: 0, done: false, counted: true });
  });

  it('le reste (100 % − total) va à la personne du champ « personne », sinon reste non attribué et sans coût', () => {
    const a = action({ responsable: 'Paul Petit', charge: 10 });
    const b = action({ charge: 10 });
    const c = cost([a, b], [rate('marie', 450), rate('paul', 300)], parts({ [a.id]: [{ personId: 'marie', percent: 60 }], [b.id]: [{ personId: 'marie', percent: 60 }] }));
    expect(byId(c, 'marie')).toMatchObject({ load: 12, cost: 5400 });
    expect(byId(c, 'paul')).toMatchObject({ load: 4, cost: 1200 });
    expect(byId(c, null)).toMatchObject({ name: null, load: 4, cost: 0, unratedLoad: 4, rate: null });
    expect(c.total).toEqual({ load: 20, cost: 6600, unratedLoad: 4 });
  });

  it('personne hors liste ou sans taux : charge comptée, sans coût, dite « sans taux »', () => {
    const c = cost([action({ responsable: 'Zoé Hors-Liste', charge: 3 }), action({ responsable: 'Paul Petit', charge: 2 })], [rate('marie', 450)]);
    expect(c.people.find((p) => p.name === 'Zoé Hors-Liste')).toMatchObject({ personId: null, load: 3, cost: 0, unratedLoad: 3 });
    expect(byId(c, 'paul')).toMatchObject({ load: 2, cost: 0, unratedLoad: 2, rate: null, notApplied: null });
    expect(c.total).toEqual({ load: 5, cost: 0, unratedLoad: 5 });
  });

  it('taux saisi « par h » pour une charge en « j » : ni appliqué ni converti, et dit', () => {
    const c = cost([action({ responsable: 'Marie Durand', charge: 10 })], [rate('marie', 60, 'h')]);
    expect(byId(c, 'marie')).toMatchObject({ load: 10, cost: 0, unratedLoad: 10, rate: null, notApplied: { reason: 'unit' } });
    expect(c.notApplied).toHaveLength(1);
    expect(c.notApplied[0]!.text).toBe('Taux de « Marie Durand » : 60 € par h. Le projet compte la charge en j : ce taux n’est ni appliqué ni converti.');
  });

  it('taux saisi dans une autre devise que celle du budget : ni appliqué ni converti, et dit', () => {
    const c = cost([action({ responsable: 'Marie Durand', charge: 10 })], [rate('marie', 500, 'j', '$')]);
    expect(byId(c, 'marie')).toMatchObject({ cost: 0, unratedLoad: 10, rate: null, notApplied: { reason: 'currency' } });
    expect(c.notApplied[0]!.text).toBe('Taux de « Marie Durand » : 500 $ par j. Le budget du projet est en € : ce taux n’est ni appliqué ni converti.');
  });

  it('deux taux pour une même personne (fusion) : aucun n’est appliqué, jamais additionnés ni choisis en silence', () => {
    const c = cost([action({ responsable: 'Marie Durand', charge: 10 })], [rate('marie', 450), rate('marie', 300)]);
    expect(byId(c, 'marie')).toMatchObject({ cost: 0, unratedLoad: 10, rate: null, notApplied: { reason: 'several' } });
    expect(c.total.cost).toBe(0);
    expect(c.notApplied[0]!.text).toBe('« Marie Durand » a deux taux depuis une fusion (450 € par j, 300 € par j) : aucun n’est appliqué tant qu’un seul n’est pas choisi.');
    // Un seul taux choisi : appliqué.
    expect(byId(cost([action({ responsable: 'Marie Durand', charge: 10 })], [rate('marie', 300)]), 'marie')).toMatchObject({ cost: 3000, unratedLoad: 0 });
  });

  it('personne retirée de la liste : sa part reste comptée en charge, non attribuée et sans coût', () => {
    const a = action({ responsable: 'Paul Petit', charge: 10 });
    const c = cost([a], [rate('paul', 300)], parts({ [a.id]: [{ personId: null, percent: 50 }] }));
    expect(byId(c, null)).toMatchObject({ load: 5, cost: 0, unratedLoad: 5 });
    expect(byId(c, 'paul')).toMatchObject({ load: 5, cost: 1500 });
  });

  it('coût par élément : un élément terminé est rendu avec son coût et compte dans le coût total, pas dans le coût restant (R-a3) ; un élément annulé ou supprimé n’est jamais rendu', () => {
    const open = action({ responsable: 'Marie Durand', charge: 2 });
    const done = action({ responsable: 'Marie Durand', charge: 4 }, { state: 'terminee' });
    const cancelled = action({ responsable: 'Marie Durand', charge: 8 }, { state: 'annulee' });
    const deleted = action({ responsable: 'Marie Durand', charge: 16 }, { deletedAt: '2026-02-01T00:00:00Z' } as Partial<Item>);
    const c = cost([open, done, cancelled, deleted], [rate('marie', 100)]);
    expect(c.items.map((i) => [i.itemId, i.cost, i.done, i.counted])).toEqual([
      [open.id, 200, false, true],
      [done.id, 400, true, true],
    ]);
    expect(c.total).toEqual({ load: 6, cost: 600, unratedLoad: 0 });
    expect(c.remaining).toEqual({ load: 2, cost: 200, unratedLoad: 0 });
    expect(byId(c, 'marie')).toMatchObject({ load: 6, cost: 600, remaining: { load: 2, cost: 200, unratedLoad: 0 } });
  });

  it('méthode qui coche « compter les terminés » (`includeDone`) : la case n’a plus d’effet (R-a3) — coût total avec l’élément terminé, coût restant sans', () => {
    const d2: MethodDefinition = structuredClone(def);
    (d2.modules!.finance as { workload: { includeDone?: boolean } }).workload.includeDone = true;
    const done = action({ responsable: 'Marie Durand', charge: 4 }, { state: 'terminee' });
    const c = computeResourceCost(d2, resolveFinanceConfig(d2), [done], { people, parts: new Map(), rates: [rate('marie', 100)], today: '2026-12-30' });
    expect(c.items[0]).toMatchObject({ cost: 400, done: true, counted: true });
    expect(c.total.cost).toBe(400);
    expect(c.remaining).toEqual({ load: 0, cost: 0, unratedLoad: 0 });
  });

  it('méthode sans charge configurée : rien n’est calculé, et c’est dit', () => {
    const bare: MethodDefinition = { ...simpleMethod, key: 'test.bao5.nue', version: '1.0.0' };
    const c = computeResourceCost(bare, resolveFinanceConfig(bare), [action({ responsable: 'Marie Durand', charge: 2 })], { people, parts: new Map(), rates: [rate('marie', 100)], today: '2026-12-30' });
    expect(c).toMatchObject({ configured: false, people: [], items: [], total: { load: 0, cost: 0, unratedLoad: 0 } });
    expect(c.explanations[0]).toContain('ne configure pas la charge');
  });

  it('centimes : 33 % de 10 j à 99,99 € → 329,97 € (arrondi au centième, une seule fois)', () => {
    const a = action({ charge: 10 });
    const c = cost([a], [rate('marie', 99.99)], parts({ [a.id]: [{ personId: 'marie', percent: 33 }] }));
    expect(byId(c, 'marie')).toMatchObject({ load: 3.3, cost: 329.97 });
  });
});
