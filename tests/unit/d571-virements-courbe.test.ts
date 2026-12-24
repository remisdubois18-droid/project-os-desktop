/** D-571 (UC-18) : virements entre lignes, quantité × prix, réserve pour imprévus, courbe des dépenses. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { computeBudget, resolveFinanceConfig } from '../../src/core/finance';
import { computeBudgetCurve } from '../../src/core/finance/budget-curve';
import { computeTransfers } from '../../src/core/finance/budget-transfers';
import { budgetLineTypes, savingLineCandidates } from '../../src/core/changes/report-budget';
import { simpleMethod as def } from '../../src/core/methods/builtin';

const state = resolveFinanceConfig(def);
let n = 0;
const item = (typeKey: string, state0: string, fields: FieldValues, over: Partial<Item> = {}): Item => {
  n++;
  return { id: `i${n}`, projectId: 'p', typeKey, ref: `X-${n}`, seq: n, title: `T${n}`, state: state0, fields, phase: null, deletedAt: null, createdAt: '2026-01-01T00:00:00.000Z', rev: 1, ...over } as Item;
};
const line = (fields: FieldValues, st = 'demande', over: Partial<Item> = {}) => item('ligne_budgetaire', st, fields, over);
const move = (from: Item, to: Item, montant: number | null, st = 'valide') => item('virement', st, { ligne_origine: from.id, ligne_arrivee: to.id, ...(montant === null ? {} : { montant }) });
const budget = (...items: Item[]) => computeBudget(def, state, items);

describe('virements', () => {
  it('un virement validé change les deux lignes, jamais le total', () => {
    const a = line({ montant_prevu: 1000 });
    const b = line({ montant_prevu: 200, montant_engage: 450 });
    const before = budget(a, b);
    expect(before.alerts.some((x) => x.level === 'danger')).toBe(true);
    const s = budget(a, b, move(a, b, 300.1), move(a, b, 50, 'propose'), move(a, b, 70, 'refuse'));
    expect(s.lines.map((l) => [l.planned, l.initialPlanned, l.transferred])).toEqual([[699.9, 1000, -300.1], [500.1, 200, 300.1]]);
    expect(s.totals.planned).toBe(before.totals.planned);
    expect(s.lines[1]!.overruns).toEqual([]);
    expect(s.transfers!.rows.map((t) => t.status).sort()).toEqual(['counted', 'pending', 'refused']);
  });

  it('un virement impossible à compter n’est compté d’aucun côté, et c’est dit', () => {
    const a = line({ montant_prevu: 100 });
    const b = line({ montant_prevu: 100 });
    const gone = line({ montant_prevu: 100 }, 'demande', { deletedAt: '2026-02-01T00:00:00.000Z' });
    const cancelled = line({ montant_prevu: 100 }, 'annulee');
    const s = budget(a, b, gone, cancelled, move(a, gone, 10), move(a, cancelled, 10), move(a, a, 10), move(a, b, null));
    expect(s.lines.filter((l) => !l.excluded).map((l) => l.planned)).toEqual([100, 100]);
    expect(s.transfers!.rows.every((t) => t.status === 'invalid')).toBe(true);
    expect(s.alerts.filter((x) => x.message.includes('non compté'))).toHaveLength(4);
  });

  it('une économie ne reprend jamais plus que le prévu qui reste après les virements', () => {
    const a = line({ montant_prevu: 10000 });
    const b = line({ montant_prevu: 100 });
    const items = [a, b, move(a, b, 8000)];
    const net = computeTransfers(def, state.config!.budget!, items).net;
    const setup = { types: budgetLineTypes(def, state) };
    expect(savingLineCandidates(def, setup, items, 5000, net).map((l) => [l.available, l.canGive])).toEqual([[2000, false], [100, false]]);
    expect(savingLineCandidates(def, setup, items, 2000, net)[0]!.canGive).toBe(true);
  });

  it('retirer plus que le prévu est une alerte', () => {
    const a = line({ montant_prevu: 100 });
    const b = line({});
    const s = budget(a, b, move(a, b, 150));
    expect(s.lines.map((l) => l.planned)).toEqual([-50, 150]);
    expect(s.alerts.map((x) => x.message).join()).toContain('retirent plus que le montant prévu');
  });
});

it('quantité × prix unitaire : seulement quand le montant prévu est vide', () => {
  const s = budget(line({ quantite: 3, prix_unitaire: 19.99 }), line({ montant_prevu: 10, quantite: 3, prix_unitaire: 5 }), line({ quantite: 3 }));
  expect(s.lines.map((l) => [l.planned, l.plannedFromQuantity])).toEqual([[59.97, true], [10, undefined], [null, undefined]]);
});

it('réserve pour imprévus : virements et dépenses déduits', () => {
  const r = line({ categorie: 'reserve', montant_prevu: 1000, montant_engage: 100 });
  const a = line({ montant_prevu: 10 });
  expect(budget(r, a, move(r, a, 300)).reserve).toEqual({ planned: 700, remaining: 600 });
  expect(budget(a).reserve).toBeUndefined();
});

describe('courbe des dépenses', () => {
  it('cumuls par mois, montants sans date à part, prévision au coût final estimé', () => {
    const s = budget(
      line({ montant_prevu: 100, date_prevue: '2026-01-20', montant_engage: 100, montant_realise: 100, date_commande: '2026-01-05' }),
      line({ montant_prevu: 200, date_prevue: '2026-04-10', cout_final_estime: 250 }),
      line({ montant_prevu: 50 }),
      line({ montant_prevu: 999, date_prevue: '2026-02-01' }, 'annulee'),
    );
    const c = computeBudgetCurve(s, '2026-02-15')!;
    expect(c.months).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
    expect(c.planned).toEqual([100, 100, 100, 300]);
    expect(c.committed).toEqual([100, 100, null, null]);
    expect(c.actual).toEqual([100, 100, null, null]);
    expect(c.forecast).toEqual([null, 150, 150, 400]);
    expect(c.undated).toEqual({ planned: 50, committed: 0, actual: 0 });
  });

  it('une commande datée après ce mois est dite à part, jamais perdue', () => {
    const c = computeBudgetCurve(budget(line({ montant_prevu: 100, montant_engage: 4000, date_commande: '2027-01-10' })), '2026-12-15')!;
    expect(c.later).toEqual({ committed: 4000, actual: 0 });
    expect(c.committed).toEqual([0, null]);
  });

  it('rien à dessiner sans date, sur un seul mois, ou avec une date aberrante', () => {
    expect(computeBudgetCurve(budget(line({ montant_prevu: 1 })), '2026-02-15')).toBeNull();
    expect(computeBudgetCurve(budget(line({ montant_prevu: 1, date_prevue: '2026-02-01' })), '2026-02-15')).toBeNull();
    expect(computeBudgetCurve(budget(line({ montant_prevu: 1, date_prevue: '1926-02-01' })), '2026-02-15')).toBeNull();
  });
});
