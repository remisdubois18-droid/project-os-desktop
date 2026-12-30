/** D-576 — choix sous un budget et une charge : résultat optimal (comparé à toutes les combinaisons), choix imposés, données absentes. */
import { describe, expect, it } from 'vitest';
import type { SelectionCandidate, SelectionEntry } from '../../src/core/contracts/api/portfolio-selection';
import { usualCurrency } from '../../src/core/portfolio/currency';
import { asIsText, budgetCurve, decisionText, displayOrder, rowCostText, scoreShare, solveSelection, type SelectionLimits } from '../../src/core/portfolio/selection';

const c = (id: string, score: number | null, cost: number | null, loadDays: number | null = null, currency = '€'): SelectionCandidate => ({
  kind: 'project', id, ref: null, name: id, program: null, direction: null, score, scores: {}, cost, currency, loadDays,
});
const lim = (budget: number | null, loadDays: number | null = null, entries: SelectionEntry[] = []): SelectionLimits => ({ budget, currency: '€', loadDays, entries });
const force = (id: string, mode: SelectionEntry['mode'], cost: number | null = null, loadDays: number | null = null): SelectionEntry => ({ kind: 'project', id, mode, cost, loadDays });
const kept = (l: SelectionLimits, list: SelectionCandidate[]) => solveSelection(l, list).rows.filter((r) => r.kept).map((r) => r.id);
const reasons = (l: SelectionLimits, list: SelectionCandidate[]) => Object.fromEntries(solveSelection(l, list).rows.map((r) => [r.id, r.reason]));

describe('meilleur ensemble', () => {
  it('ne prend pas le plus fort score s’il empêche un meilleur total', () => {
    const list = [c('gros', 90, 100), c('a', 60, 50), c('b', 55, 50)];
    expect(kept(lim(100), list)).toEqual(['a', 'b']);
    expect(reasons(lim(100), list).gros).toBe('over_budget');
  });

  it('égal au meilleur de toutes les combinaisons, sur 300 tirages, avec une ou deux limites', () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647) % n) + 1;
    for (let t = 0; t < 300; t += 1) {
      const list = Array.from({ length: 9 }, (_, i) => c(`p${i}`, rnd(100), rnd(50) * 100, rnd(40)));
      const l = lim(rnd(200) * 100, t % 2 === 0 ? null : rnd(150));
      let best = 0;
      for (let m = 0; m < 512; m += 1) {
        const set = list.filter((_, i) => m & (1 << i));
        const sum = (f: (x: SelectionCandidate) => number) => set.reduce((n, x) => n + f(x), 0);
        if (sum((x) => x.cost!) <= l.budget! && (l.loadDays === null || sum((x) => x.loadDays!) <= l.loadDays)) best = Math.max(best, sum((x) => x.score!));
      }
      const o = solveSelection(l, list);
      expect(o.exact).toBe(true);
      expect(o.score).toBe(best);
      expect(o.overBudget || o.overLoad).toBe(false);
    }
  });

  it('égal au meilleur ensemble avec des centimes, de gros montants et des coûts ou des jours à zéro', () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const cents = (n: number) => Math.round(n * 100);
    for (const max of [80, 800_000_000]) {
      for (let t = 0; t < 400; t += 1) {
        const list = Array.from({ length: 7 }, (_, i) => c(`p${i}`, rnd(100) + 1, rnd(4) === 0 ? 0 : rnd(max) / 100, rnd(4) === 0 ? 0 : rnd(80) / 10));
        const l = lim((rnd(max) * 3) / 100, rnd(200) / 10);
        let best = 0;
        for (let m = 0; m < 128; m += 1) {
          const set = list.filter((_, i) => m & (1 << i));
          if (set.reduce((n, x) => n + cents(x.cost!), 0) <= cents(l.budget!) && set.reduce((n, x) => n + cents(x.loadDays!), 0) <= cents(l.loadDays!)) best = Math.max(best, set.reduce((n, x) => n + x.score!, 0));
        }
        const o = solveSelection(l, list);
        expect([o.exact, o.score, o.overBudget, o.overLoad]).toEqual([true, best, false, false]);
      }
    }
    // Trois charges arrondies à 0,34 j ne tiennent pas dans 1,01 j.
    expect(solveSelection(lim(null, 1.01), [1, 2, 3].map((i) => c(`x${i}`, 10, 0, 0.335)))).toMatchObject({ kept: 2, overLoad: false });
  });

  it('recherche arrêtée : tout élément qui tient encore est pris', () => {
    const list = Array.from({ length: 30 }, (_, i) => c(`p${i}`, 10 + i, 100 + i));
    const o = solveSelection(lim(1500), list, 3);
    expect(o.exact).toBe(false);
    expect(o.rows.filter((r) => !r.kept).every((r) => o.cost + r.cost! > 1500 && r.reason === 'over_budget')).toBe(true);
  });

  it('à score égal, le moins cher ; même entrée, même résultat', () => {
    const list = [c('cher', 50, 90), c('moins', 50, 40)];
    expect(kept(lim(100), list)).toEqual(['moins']);
    expect(solveSelection(lim(100), list)).toEqual(solveSelection(lim(100), list));
  });

  it('sans limite, tout ce qui est noté est retenu, même sans coût', () => {
    expect(kept(lim(null), [c('a', 10, null), c('b', null, 5), c('c', 20, 5, null, 'USD')])).toEqual(['a', 'c']);
  });

  it('200 projets : borné en temps, dans les limites, et dit s’il n’a pas tout examiné', () => {
    const list = Array.from({ length: 200 }, (_, i) => c(`p${i}`, 40 + (i * 37) % 60, 1000 + ((i * 7919) % 5000), 5 + (i % 30)));
    const o = solveSelection(lim(150_000, 900), list);
    expect(o.cost).toBeLessThanOrEqual(150_000);
    expect(o.loadDays).toBeLessThanOrEqual(900);
    expect(o.kept).toBeGreaterThan(20);
    expect(solveSelection(lim(150_000, 900), list, 50).exact).toBe(false);
  });
});

describe('choix imposés et données absentes', () => {
  it('un projet imposé prend sa part du budget ; le dépassement est dit', () => {
    const list = [c('impose', 5, 80), c('a', 60, 50), c('b', 40, 20)];
    expect(kept(lim(100, null, [force('impose', 'in')]), list)).toEqual(['impose', 'b']);
    const o = solveSelection(lim(50, null, [force('impose', 'in')]), list);
    expect([o.overBudget, o.kept, o.cost]).toEqual([true, 1, 80]);
    expect(kept(lim(100, null, [force('a', 'out')]), list)).not.toContain('a');
  });

  it('chaque absence a sa raison ; un coût saisi dans l’essai la lève', () => {
    const list = [c('sansNote', null, 10), c('sansCout', 50, null), c('dollars', 50, 10, null, 'USD'), c('zero', 0, 10)];
    expect(reasons(lim(100), list)).toEqual({ sansNote: 'no_score', sansCout: 'no_cost', dollars: 'other_currency', zero: 'no_value' });
    expect(reasons(lim(null, 10), [c('x', 50, 10)])).toEqual({ x: 'no_load' });
    const o = solveSelection(lim(100, null, [force('sansCout', 'auto', 30), force('dollars', 'auto', 20)]), list);
    expect(o.rows.filter((r) => r.kept).map((r) => [r.id, r.cost, r.costTyped])).toEqual([['sansCout', 30, true], ['dollars', 20, true]]);
    expect(o.rows.every((r) => r.foreign === null)).toBe(true);
  });

  it('un projet imposé sans coût est compté à part : le total est un minimum', () => {
    const o = solveSelection(lim(100, null, [force('x', 'in')]), [c('x', null, null)]);
    expect([o.kept, o.cost, o.keptWithoutCost]).toEqual([1, 0, 1]);
  });
});

describe('courbe, part et ordre', () => {
  const list = [c('a', 60, 50), c('b', 30, 50), c('c', 10, 100)];
  it('la courbe ne baisse jamais et finit à tout ce qui est chiffré', () => {
    const curve = budgetCurve(lim(120), list);
    expect(curve.map((p) => p.budget)).toContain(120);
    expect(curve[0]).toEqual({ budget: 0, score: 0, kept: 0 });
    expect(curve[curve.length - 1]).toEqual({ budget: 200, score: 100, kept: 3 });
    for (let i = 1; i < curve.length; i += 1) expect(curve[i]!.score).toBeGreaterThanOrEqual(curve[i - 1]!.score);
    expect(budgetCurve(lim(10), [c('x', 50, null)])).toEqual([]);
  });
  it('part du score et ordre d’affichage', () => {
    const o = solveSelection(lim(50), list);
    expect(scoreShare(o)).toBe(0.6);
    expect(scoreShare(solveSelection(lim(50), []))).toBeNull();
    expect(displayOrder(solveSelection(lim(60, null, [force('c', 'in')]), [...list]).rows).map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('mêmes chiffres partout (relecture de la version 2)', () => {
  it('la courbe donne la part du résumé, arrondie une seule fois', () => {
    const list = [c('a', 190.625, 80), c('b', 159.375, 100)];
    const own = budgetCurve(lim(80), list).find((p) => p.budget === 80)!;
    const share = scoreShare(solveSelection(lim(80), list))! * 100;
    expect(own.score).toBe(share);
    expect(Math.round(own.score)).toBe(54);
  });
  it('un coût manquant est dit dans la décision proposée', () => {
    const list = [c('a', 50, 75), c('b', 40, null)];
    const text = (l: SelectionLimits, among = list) => decisionText(l, solveSelection(l, among)).replace(/\s/g, ' ');
    expect(text(lim(80, null, [force('b', 'in')]))).toBe('2 éléments retenus sur 2, pour 75,00 € (1 sans coût) sur un budget de 80,00 €.');
    expect(text(lim(null, null, [force('b', 'out')]))).toBe('1 élément retenu sur 2, pour 75,00 €.');
    // Limite de jours : les jours pris sont dits aussi, avec ce qui n'est pas chiffré ; sans limite, ils ne disent rien.
    const days = [{ ...c('a', 50, 75), loadDays: 10 }, { ...c('b', 40, 5), loadDays: null }];
    expect(text(lim(80, 20, [force('b', 'in')]), days)).toBe('2 éléments retenus sur 2, pour 80,00 € sur un budget de 80,00 €, 10 j (1 sans charge) sur 20.');
  });
});

// AR-04, D-1220 : mettre en route la TVA d'un projet le sortait d'un essai déjà gardé, ou le comptait pour zéro.
describe('même monnaie, autre base de TVA', () => {
  const list = [c('ht', 50, 52000, null, '€ HT'), c('eur', 80, 23000), c('usd', 90, 10, null, 'USD')];
  it('le coût connu compte tel quel, et l’essai le dit', () => {
    const o = solveSelection(lim(60000, null, [{ kind: 'project', id: 'ht', mode: 'in', cost: null, loadDays: null }, { kind: 'project', id: 'eur', mode: 'in', cost: null, loadDays: null }]), list);
    expect(o).toMatchObject({ cost: 75000, overBudget: true, keptWithoutCost: 0 });
    expect(o.rows.find((r) => r.id === 'ht')).toMatchObject({ cost: 52000, foreign: { cost: 52000, currency: '€ HT' } });
    expect(asIsText('€', o.rows)).toBe('Dont 1 coût en € HT, compté tel quel : l’essai est en €.');
    expect(decisionText({ budget: 60000, currency: '€', loadDays: null }, o)).toContain(asIsText('€', o.rows));
    expect(rowCostText(o.rows.find((r) => r.id === 'ht')!, '€')!.replace(/\s/g, ' ')).toBe('52 000,00 € HT');
  });
  it('en automatique aussi ; une autre monnaie reste dehors ; un coût écrit dans l’essai l’emporte', () => {
    const o = solveSelection(lim(60000), list);
    expect(o.rows.map((r) => [r.id, r.kept, r.reason])).toEqual([['ht', false, 'over_budget'], ['eur', true, 'best'], ['usd', false, 'other_currency']]);
    const typed = solveSelection(lim(60000, null, [{ kind: 'project', id: 'ht', mode: 'in', cost: 30000, loadDays: null }]), list);
    expect(typed.rows.find((r) => r.id === 'ht')).toMatchObject({ cost: 30000, foreign: null });
    expect(asIsText('€', typed.rows)).toBe('');
  });
  it('devise proposée : la plus répandue', () => {
    expect(usualCurrency(['€', '€ HT', '€ HT'], '€')).toBe('€ HT');
    expect(usualCurrency(['€', '€ HT'], '€')).toBe('€');
    expect(usualCurrency([], '€')).toBe('€');
  });
});
