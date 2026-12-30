/** D-1216 (AR-01) : l'arrondi de la TVA n'alerte plus pour un centime, un vrai dépassement alerte toujours. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { projectBudget } from '../../src/core/finance/project-budget';
import { computeProcurement, resolveProcurementConfig } from '../../src/core/procurement';
import { exceeds, remainder, vatOf, vatSlack } from '../../src/core/vat';
import { budgetHeadline } from '../../src/renderer/features/finance/BudgetOutlookSection';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases')!;
const VAT: FieldValues = { outil_tva_suivi: 'ht', outil_tva_saisie: 'ttc', outil_tva_taux: 20 };

let n = 0;
const item = (typeKey: string, fields: FieldValues, state: string | null): Item =>
  ({ id: `i${++n}`, projectId: 'p', typeKey, ref: `R-${n}`, title: `Élément ${n}`, state, fields, rev: 1, position: n, parentId: null, deletedAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }) as unknown as Item;

/** Un marché, une ligne et une commande de `limit`, puis des factures payées. */
function project(limit: number, invoices: number[]) {
  const market = item('marche', { montant_initial: limit }, 'en_cours');
  const line = item('ligne_budgetaire', { montant_prevu: limit }, null);
  const links = { marche: market.id, ligne_budgetaire: line.id };
  const order = item('commande', { montant: limit, ...links }, 'en_cours');
  return [market, line, order, ...invoices.map((montant) => item('facture', { montant, ...links, commande: order.id, date_paiement: '2026-02-01' }, 'close'))];
}
const read = (items: Item[], envelope: number) => ({
  budget: projectBudget(def, items, { ...VAT, enveloppe_budgetaire: envelope }),
  buying: computeProcurement(def, resolveProcurementConfig(def), items, '2026-12-30', undefined, vatOf(VAT)),
});

describe('arrondi de la TVA (D-1216)', () => {
  it('100 € TTC payés en trois fois sur 100 € TTC prévus : ni alerte, ni reste négatif', () => {
    const { budget, buying } = read(project(100, [33.33, 33.33, 33.34]), 100);
    // Le cas même qui alertait : converties une par une, les factures font un centime de plus que le prévu.
    expect(budget.totals).toMatchObject({ planned: 83.33, actual: 83.34 });
    expect(budget.alerts).toEqual([]);
    expect(budget.outlook!.alerts).toEqual([]);
    expect(budget.lines[0]).toMatchObject({ overruns: [], paidOverrun: null, toCommit: 0, toPay: 0, forecastVariance: 0 });
    expect(budget.variances.actual).toBe(0);
    expect(budget.explanations.find((e) => e.key === 'variance_actual')!.text).toContain('(arrondi de la TVA, compté pour 0)');
    expect(budgetHeadline(budget).parts.find((p) => p.key === 'remaining')!.value).toBe(0);
    expect(buying.alerts).toEqual([]);
    expect(buying.contracts[0]!.remaining).toBe(0);
  });

  it('un vrai dépassement alerte toujours, partout', () => {
    const { budget, buying } = read(project(100, [33.33, 33.33, 33.44]), 100);
    expect(budget.lines[0]!.overruns).toEqual(['actual']);
    expect(budget.lines[0]!.paidOverrun).toMatchObject({ computed: 0.1 });
    expect(budget.alerts.length).toBeGreaterThanOrEqual(3);
    expect(budget.variances.actual).toBe(-0.1);
    expect(buying.alerts.map((a) => a.kind).sort()).toEqual(['ceiling', 'invoiced_over_ordered']);
    expect(buying.contracts[0]!.remaining).toBe(-0.1);
  });

  it('sans conversion, un seul centime de trop est un dépassement', () => {
    const items = project(100, [100.01]);
    const same = { ...VAT, outil_tva_saisie: 'ht' };
    const budget = projectBudget(def, items, same);
    expect(budget.converted).toBeUndefined();
    expect(budget.lines[0]!.overruns).toEqual(['actual']);
    expect(projectBudget(def, items, {}).lines[0]!.overruns).toEqual(['actual']);
  });

  it('l’écart admis ne compte que les deux montants comparés : beaucoup de petites factures ne cachent pas une commande trop chère', () => {
    const items = project(100, Array.from({ length: 40 }, () => 1.2));
    items[2]!.fields.montant = 100.24;
    const { budget } = read(items, 100);
    expect(budget.totals).toMatchObject({ planned: 83.33, committed: 83.53 });
    expect(budget.lines[0]!.overruns).toEqual(['committed']);
    expect(budget.variances.committed).toBe(-0.2);
    expect(budget.explanations.find((e) => e.key === 'variance_committed')!.text).toContain('(négatif : dépassement)');
    expect(budget.lines[0]!.converted).toEqual({ planned: 1, committed: 1, actual: 40, forecast: 1 });
    // Une autre ligne où prévu et commandé sont égaux n'élargit pas l'écart admis sur le total.
    const quiet = Array.from({ length: 30 }, () => project(50, []).slice(1)).flat();
    expect(read([...items, ...quiet], 9000).budget.variances.committed).toBe(-0.2);
  });

  it('un avoir rend sa somme au « reste disponible » et à la réserve, au centime malgré l’arrondi', () => {
    const [market, line, order, invoice] = project(100, [100]);
    line!.fields.categorie = 'reserve';
    const credit = item('facture', { ...invoice!.fields, montant: -30.01, outil_avoir: true }, 'close');
    const budget = projectBudget(def, [market!, line!, order!, invoice!, credit], { ...VAT, enveloppe_budgetaire: 100 });
    expect(budget.lines[0]).toMatchObject({ committed: 83.33, actual: 58.32, credited: 25.01, toPay: 0, forecast: 58.32 });
    expect(budgetHeadline(budget).parts.find((p) => p.key === 'remaining')!.value).toBe(25.01);
    expect(budget.reserve).toEqual({ planned: 83.33, remaining: 25.01 });
  });

  it('un virement converti s’arrondit lui aussi', () => {
    const [from, to] = [item('ligne_budgetaire', { montant_prevu: 100 }, null), item('ligne_budgetaire', { montant_prevu: 0 }, null)];
    const order = item('commande', { montant: 100.02, ligne_budgetaire: to.id }, 'en_cours');
    const moves = [1, 2, 3].map(() => item('virement', { ligne_origine: from.id, ligne_arrivee: to.id, montant: 33.34 }, 'valide'));
    const line = projectBudget(def, [from, to, order, ...moves], VAT).lines.find((l) => l.id === to.id)!;
    expect(line).toMatchObject({ planned: 83.34, committed: 83.35, overruns: [], toCommit: 0, converted: { planned: 4, committed: 1 } });
  });

  it('l’écart admis suit le nombre de montants convertis', () => {
    expect([0, 1, 2, 3, 10].map(vatSlack)).toEqual([0, 0.01, 0.01, 0.02, 0.05]);
    expect(exceeds(100.01, 100)).toBe(true);
    expect(exceeds(100.01, 100, 0.01)).toBe(false);
    expect(exceeds(100.02, 100, 0.01)).toBe(true);
    expect([remainder(-0.01, 0.01), remainder(-0.02, 0.01), remainder(0.01, 0.01), remainder(-0.01)]).toEqual([0, -0.02, 0.01, -0.01]);
  });
});
