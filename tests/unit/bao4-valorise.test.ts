/**
 * BAO-4 étape 2 (UC-18) — aide pure du **réalisé valorisé** (`src/core/timesheets/valued.ts`) : temps passés × taux appliqué de la
 * personne (BAO-5), daté, par période. Elle ne rend que des totaux par période ; une ligne par personne seulement à la demande de
 * l'appelant, qui ne la fait que pour un compte qui a le droit du taux. Rien n'est converti ni estimé. Nombres écrits en dur.
 * Mutations visées : temps d'une personne sans taux valorisé quand même, temps d'une autre unité compté, ligne par personne rendue
 * sans la demande, temps daté après la date d'état compté.
 */
import { describe, expect, it } from 'vitest';
import type { StoredRate } from '../../src/core/resources';
import { valueActuals, type TimeEntry } from '../../src/core/timesheets';

const CTX = { unit: 'j', currency: '€' };
const rate = (personId: string, amount: number, over: Partial<StoredRate> = {}): StoredRate => ({ personId, amount, currency: '€', unit: 'j', ...over });
const time = (personId: string, day: string, quantity: number, over: Partial<TimeEntry> = {}): TimeEntry => ({ itemId: 'a', personId, day, quantity, unit: 'j', ...over });
const ENTRIES = [time('m', '2026-01-12', 2), time('m', '2026-02-03', 1), time('p', '2026-02-03', 3), time('m', '2026-03-10', 0.5), time('x', '2026-03-10', 4)];
const RATES = [rate('m', 400), rate('p', 500)];

describe('BAO-4 étape 2 — réalisé valorisé', () => {
  it('temps × taux appliqué, par mois : totaux par période, total général, charge sans taux dite à part', () => {
    const v = valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'month' });
    expect(v.periods).toEqual([
      { key: '2026-01', start: '2026-01-01', end: '2026-01-31', quantity: 2, cost: 800, unratedQuantity: 0 },
      { key: '2026-02', start: '2026-02-01', end: '2026-02-28', quantity: 4, cost: 1900, unratedQuantity: 0 },
      { key: '2026-03', start: '2026-03-01', end: '2026-03-31', quantity: 4.5, cost: 200, unratedQuantity: 4 },
    ]);
    expect(v.total).toEqual({ quantity: 10.5, cost: 2900, unratedQuantity: 4 });
    expect(v).toMatchObject({ unit: 'j', currency: '€', period: 'month', otherUnitEntries: 0 });
  });

  it('jamais une ligne par personne sans la demande de l’appelant ; avec elle, une ligne par personne et son taux appliqué', () => {
    const plain = valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'year' });
    expect('byPerson' in plain).toBe(false);
    expect(JSON.stringify(plain)).not.toMatch(/"personId"|"rate"|400|500/);
    const detailed = valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'year', people: true });
    expect(detailed.periods).toEqual([{ key: '2026', start: '2026-01-01', end: '2026-12-31', quantity: 10.5, cost: 2900, unratedQuantity: 4 }]);
    expect(detailed.byPerson).toEqual([
      { personId: 'm', quantity: 3.5, cost: 1400, unratedQuantity: 0, rate: { amount: 400, currency: '€', unit: 'j' } },
      { personId: 'p', quantity: 3, cost: 1500, unratedQuantity: 0, rate: { amount: 500, currency: '€', unit: 'j' } },
      { personId: 'x', quantity: 4, cost: 0, unratedQuantity: 4, rate: null },
    ]);
  });

  it('daté : seuls les temps jusqu’à la date d’état (incluse) et depuis la date de début comptent', () => {
    expect(valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'month', until: '2026-02-03' }).total).toEqual({ quantity: 6, cost: 2700, unratedQuantity: 0 });
    expect(valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'month', from: '2026-02-04' }).total).toEqual({ quantity: 4.5, cost: 200, unratedQuantity: 4 });
    expect(valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'week', until: '2026-01-31' }).periods).toEqual([
      { key: '2026-01-12', start: '2026-01-12', end: '2026-01-18', quantity: 2, cost: 800, unratedQuantity: 0 },
    ]);
    expect(valueActuals(ENTRIES, { rates: RATES, context: CTX }, { period: 'day', until: '2026-01-31' }).periods.map((p) => [p.key, p.start, p.end])).toEqual([['2026-01-12', '2026-01-12', '2026-01-12']]);
  });

  it('taux non appliqué (autre unité, autre devise, deux taux depuis une fusion) : aucun coût, la quantité est « sans taux » ; rien n’est converti', () => {
    const v = valueActuals(
      [time('m', '2026-01-12', 2), time('p', '2026-01-12', 3), time('q', '2026-01-12', 1)],
      { rates: [rate('m', 50, { unit: 'h' }), rate('p', 500, { currency: '$' }), rate('q', 100), rate('q', 200)], context: CTX },
      { period: 'month' },
    );
    expect(v.total).toEqual({ quantity: 6, cost: 0, unratedQuantity: 6 });
  });

  it('un temps saisi dans une autre unité que celle de la méthode n’est ni compté ni converti, et c’est compté à part', () => {
    const v = valueActuals([time('m', '2026-01-12', 2), time('m', '2026-01-13', 8, { unit: 'h' })], { rates: RATES, context: CTX }, { period: 'month' });
    expect(v.total).toEqual({ quantity: 2, cost: 800, unratedQuantity: 0 });
    expect(v.otherUnitEntries).toBe(1);
  });

  it('une personne absorbée par une fusion suit la personne gardée quand l’appelant le résout ; les seuls éléments demandés sont comptés', () => {
    const entries = [time('old', '2026-01-12', 2), time('m', '2026-01-13', 1, { itemId: 'b' })];
    const resolved = valueActuals(entries, { rates: RATES, context: CTX, resolvePerson: (id) => (id === 'old' ? 'm' : id) }, { period: 'month', people: true });
    expect(resolved.total).toEqual({ quantity: 3, cost: 1200, unratedQuantity: 0 });
    expect(resolved.byPerson!.map((p) => p.personId)).toEqual(['m']);
    expect(valueActuals(entries, { rates: RATES, context: CTX }, { period: 'month', items: (id) => id === 'b' }).total).toEqual({ quantity: 1, cost: 400, unratedQuantity: 0 });
  });

  it('arrondi au centième en fin de calcul ; aucun temps : aucune période, totaux nuls ; la règle est dite', () => {
    const v = valueActuals([time('m', '2026-01-12', 0.1), time('m', '2026-01-13', 0.2)], { rates: [rate('m', 333.33)], context: CTX }, { period: 'month' });
    expect(v.total).toEqual({ quantity: 0.3, cost: 100, unratedQuantity: 0 });
    const empty = valueActuals([], { rates: RATES, context: CTX }, { period: 'month' });
    expect(empty.periods).toEqual([]);
    expect(empty.total).toEqual({ quantity: 0, cost: 0, unratedQuantity: 0 });
    expect(empty.explanations).toEqual([
      'Réalisé valorisé = temps passés × taux de la personne (en € par j), compté au jour du temps saisi. Le taux est celui en vigueur ce jour-là : un nouveau taux daté ne change pas le coût des temps d’avant.',
      'Un temps sans taux appliqué (personne sans taux, retirée de la liste, taux dans une autre unité ou une autre devise, deux taux depuis une fusion) n’entre dans aucun coût : il est compté « sans taux ». Un temps saisi dans une autre unité que « j » n’est ni compté ni converti.',
    ]);
  });
});
