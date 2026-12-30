/**
 * D-1335, D-1336 (UC-18) — taux datés : le taux en vigueur un jour donné, le coût prévu d'un travail à cheval sur un changement, le coût des temps
 * passés, et la saisie par périodes. Attendus écrits à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { resolveFinanceConfig } from '../../src/core/finance';
import { workShares } from '../../src/core/finance/workload';
import { chooseRate, orderSteps, packSteps, rateHistoryText, rateNotAppliedText, rateOn, type StoredRate, unpackSteps } from '../../src/core/resources';
import { computeResourceCost } from '../../src/core/resources/cost';
import { valueActuals } from '../../src/core/timesheets';
import { rateCellText, rateEffectText, ratePeriods, withoutRate, withRate } from '../../src/renderer/features/resources/resources-messages';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

const j = (amount: number) => ({ amount, currency: '€', unit: 'j' });
const step = (from: string, amount: number) => ({ from, ...j(amount) });
const marie: StoredRate = { personId: 'marie', ...j(500), later: [step('2027-01-01', 600), step('2027-07-01', 650)] };
const ctx = { unit: 'j', currency: '€' };

describe('taux en vigueur un jour donné', () => {
  it('le taux du début jusqu’à la veille du changement, le nouveau dès ce jour', () => {
    expect(['2020-01-01', '2026-12-31', '2027-01-01', '2027-06-30', '2027-07-01'].map((d) => rateOn(marie, d).amount)).toEqual([500, 500, 600, 600, 650]);
    expect(rateHistoryText(marie)).toBe('500 € par j, puis 600 € par j à partir du 01/01/2027, puis 650 € par j à partir du 01/07/2027');
  });
  it('un changement vers une autre unité n’est appliqué ni converti qu’à partir de sa date', () => {
    const mixed: StoredRate = { personId: 'm', ...j(500), later: [{ from: '2027-01-01', amount: 80, currency: '€', unit: 'h' }] };
    expect(chooseRate([mixed], ctx, '2026-12-31').applied).toMatchObject({ amount: 500 });
    expect(chooseRate([mixed], ctx, '2027-01-01')).toMatchObject({ applied: null, reason: 'unit' });
  });
  it('la phrase d’un taux non appliqué dit son jour, et deux taux d’une fusion se disent en entier', () => {
    const mixed: StoredRate = { personId: 'm', amount: 80, currency: '€', unit: 'h', later: [step('2027-01-01', 500)] };
    expect(rateNotAppliedText('Marie', chooseRate([mixed], ctx, '2026-12-31'), ctx)).toContain('Taux de « Marie » au 31/12/2026 : 80 € par h.');
    expect(rateNotAppliedText('Marie', chooseRate([{ personId: 'm', ...j(500) }, marie], ctx, '2026-12-31'), ctx)).toContain('(500 € par j, 500 € par j, puis 600 € par j à partir du 01/01/2027');
  });
  it('rangés pour une valeur fermée puis relus : les mêmes ; écrits autrement : refusés', () => {
    const steps = [step('2027-01-01', 600), { from: '2027-07-01', amount: 80, currency: '€', unit: 'h' }, step('2028-01-01', 650)];
    expect(packSteps(j(500), steps.slice(0, 2))).toEqual([['2027-01-01', 600], ['2027-07-01', 80, '€', 'h']]);
    expect(unpackSteps(j(500), JSON.parse(JSON.stringify(packSteps(j(500), steps))))).toEqual(steps);
    for (const bad of [{}, [{}], [['2027-01-01']], [['2027-01-01', -1]], [['x', 1]], [['2027-01-01', 1, 2, 'j']]]) expect(unpackSteps(j(500), bad)).toBeNull();
  });
  it('changements mis en ordre, sans effet retirés ; date illisible ou en double refusée', () => {
    expect(orderSteps(j(500), [step('2027-07-01', 600), step('2027-01-01', 500)])).toEqual([step('2027-07-01', 600)]);
    expect(orderSteps(j(500), [step('2027-02-30', 600)])).toBeNull();
    expect(orderSteps(j(500), [step('2027-01-01', 600), step('2027-01-01', 700)])).toBeNull();
  });
});

describe('coût prévu', () => {
  const def = structuredClone(pilotageSimpleMethod());
  const state = resolveFinanceConfig(def);
  const people = { people: [{ id: 'marie', name: 'Marie Durand', aliases: [] }] };
  const item = (dates: { start?: string; due?: string }, extra: Partial<Item> = {}): Item =>
    ({ id: 'a', ref: 'A-1', projectId: 'p', typeKey: 'action', title: 'Serveurs', state: 'a_faire', updatedAt: '2026-11-02T10:00:00.000Z', fields: { responsable: 'Marie Durand', charge: 10, ...(dates.start ? { debut: dates.start } : {}), ...(dates.due ? { echeance: dates.due } : {}) }, ...extra }) as unknown as Item;
  const cost = (it: Item, today = '2027-03-01', rates = [marie]) => computeResourceCost(def, state, [it], { people, parts: new Map(), rates, today }).total;

  it('travail fini avant le changement : à l’ancien taux, quel que soit le jour où on le regarde', () => {
    expect(cost(item({ due: '2026-12-15' }))).toEqual({ load: 10, cost: 5000, unratedLoad: 0 });
    expect(cost(item({ due: '2026-12-15' }, { state: 'terminee' })).cost).toBe(5000);
  });
  it('travail après le changement : au nouveau taux', () => expect(cost(item({ due: '2027-01-04' }), '2026-12-01').cost).toBe(6000));
  it('travail à cheval : réparti selon les jours de travail', () => {
    // Du lundi 28/12/2026 au vendredi 08/01/2027 : 4 jours travaillés en décembre, 5 en janvier (le 01/01 est férié).
    expect(cost(item({ start: '2026-12-28', due: '2027-01-08' })).cost).toBeCloseTo((10 * (4 * 500 + 5 * 600)) / 9, 1);
  });
  it('sans date : taux d’aujourd’hui ; terminé, taux de sa fin réelle, sinon de sa dernière modification', () => {
    expect(cost(item({})).cost).toBe(6000);
    expect(cost(item({}, { state: 'terminee' })).cost).toBe(5000);
    expect(cost(item({}, { state: 'terminee', actualEnd: '2027-07-02' })).cost).toBe(6500);
  });
  it('la part dont le taux n’est pas dans la bonne unité est comptée sans taux, et c’est dit', () => {
    const mixed: StoredRate = { personId: 'marie', ...j(500), later: [{ from: '2027-01-01', amount: 80, currency: '€', unit: 'h' }] };
    const c = computeResourceCost(def, state, [item({ due: '2026-12-15' }), item({ due: '2027-02-01' })], { people, parts: new Map(), rates: [mixed], today: '2026-12-30' });
    expect(c.total).toEqual({ load: 20, cost: 5000, unratedLoad: 10 });
    expect(c.notApplied.map((n) => n.text)).toEqual(['Taux de « Marie Durand » au 01/02/2027 : 80 € par h. Le projet compte la charge en j : ce taux n’est ni appliqué ni converti.']);
  });
  it('parts d’un travail : de somme 1 ; en jours du calendrier quand aucun jour n’est travaillé', () => {
    expect(workShares('2026-12-28', '2027-01-08', ['2027-01-01'])).toEqual([4 / 9, 5 / 9]);
    expect(workShares('2027-01-02', '2027-01-03', ['2027-01-03'])).toEqual([0.5, 0.5]);
  });
});

describe('coût des temps passés', () => {
  it('chaque temps au taux de son jour', () => {
    const entry = (day: string, quantity: number) => ({ itemId: 'a', personId: 'marie', day, quantity, unit: 'j' });
    const v = valueActuals([entry('2027-01-04', 1), entry('2026-12-31', 2)], { rates: [marie], context: ctx }, { period: 'year', people: true });
    expect(v.periods.map((p) => [p.key, p.cost])).toEqual([['2026', 1000], ['2027', 600]]);
    expect(v.byPerson).toMatchObject([{ personId: 'marie', cost: 1600, rate: { amount: 600 } }]);
  });
});

describe('saisie par périodes', () => {
  const entry = { ...j(500), later: [step('2027-01-01', 600)] };
  const periods = ratePeriods(entry, '2026-12-30');
  it('chaque période dit ses jours et laquelle vaut aujourd’hui', () => {
    expect(periods.map((p) => [p.when, p.current])).toEqual([['jusqu’au 31/12/2026', true], ['à partir du 01/01/2027', false]]);
    expect(ratePeriods({ ...j(500), later: [] }, '2026-12-30').map((p) => p.when)).toEqual(['depuis le début']);
    expect(ratePeriods({ ...j(500), later: marie.later!.slice() }, '2027-01-01').map((p) => [p.when, p.current])[1]).toEqual(['du 01/01/2027 au 30/06/2027', true]);
  });
  it('nouveau taux daté, correction du début, date déplacée, retrait', () => {
    expect(withRate(periods, j(650), '2027-07-01')).toEqual({ ...j(500), later: [step('2027-01-01', 600), step('2027-07-01', 650)] });
    expect(withRate(periods, j(610), '2027-01-01')).toEqual({ ...j(500), later: [step('2027-01-01', 610)] });
    expect(withRate(periods, j(510), null, null)).toEqual({ ...j(510), later: [step('2027-01-01', 600)] });
    expect(withRate(periods, j(600), '2027-02-01', '2027-01-01')).toEqual({ ...j(500), later: [step('2027-02-01', 600)] });
    expect(withoutRate(periods, '2027-01-01')).toEqual({ ...j(500), later: [] });
  });
  it('tableau : le taux du jour, puis ce qui vient', () => {
    const rate = { personId: 'marie', conflict: false, entries: [{ ...entry, sourcePersonId: 'marie', updatedAt: '', updatedBy: '' }] };
    expect(rateCellText(rate, '2026-12-30')).toBe('500 € par j, puis 600 € par j à partir du 01/01/2027');
    expect(rateCellText(rate, '2027-01-01')).toBe('600 € par j');
  });
  it('avertissement', () => {
    expect(rateEffectText({ unit: 'j', currency: '€', quantity: 2, before: 1000, after: 1200 }).replace(/\s/g, ' ')).toBe('2 j déjà notés seront recomptés : 1 000,00 € aujourd’hui, 1 200,00 € ensuite.');
    expect(rateEffectText({ unit: 'j', currency: '€', quantity: 0.5, before: 250, after: 300 })).toContain('déjà noté sera recompté');
  });
});
