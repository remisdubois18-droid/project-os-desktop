/** D-571 (UC-18) : virements entre lignes, quantité × prix, réserve pour imprévus, courbe des dépenses. */
import { describe, expect, it } from 'vitest';
import type { BudgetTypeConfig } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { budgetExportDocument, computeBudget, plannedSplitEntries, resolveFinanceConfig } from '../../src/core/finance';
import { budgetLineYearsText } from '../../src/core/finance/budget-outlook';
import { computeBudgetCurve } from '../../src/core/finance/budget-curve';
import { computeTransfers, lineAlertText } from '../../src/core/finance/budget-transfers';
import { budgetLineTypes, savingLineCandidates } from '../../src/core/changes/report-budget';
import { computeProjectRow } from '../../src/core/portfolio';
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

  /* Relecture d'ensemble, registres-5 : « commandé 0,00 € supérieur au prévu −1 000,00 € ». */
  it('rien de commandé ni de payé : un prévu rendu négatif par un virement n’est pas un dépassement', () => {
    const a = line({ montant_prevu: 12000, montant_engage: 0, montant_realise: 0, categorie: 'materiel' });
    const b = line({ montant_prevu: 8000 });
    const s = budget(a, b, move(a, b, 13000));
    expect(s.lines[0]).toMatchObject({ planned: -1000, overruns: [] });
    expect(s.alerts.map((x) => x.message)).toEqual([expect.stringContaining('retirent plus que le montant prévu')]);
    expect(s.byState.concat(s.byCategory).filter((g) => g.overrun)).toEqual([]);
    expect(lineAlertText(s.lines[0]!)).toBe('Prévu négatif');
    // Le portefeuille lit la même règle.
    const project = { id: 'p', name: 'P', methodKey: def.key, methodVersion: def.version, status: 'active', fields: {} } as unknown as Project;
    const row = computeProjectRow({ project, methodName: def.name, def, items: [a, b, move(a, b, 13000)], phases: null, lastEvent: null, dependencyConflicts: 0 }, '2026-12-24');
    expect(row.budget).toMatchObject({ applicable: true, value: { alerts: [expect.stringContaining('retirent plus que le montant prévu')] } });
  });

  it('un montant réellement commandé sur un prévu négatif reste un dépassement, au total aussi', () => {
    const a = line({ montant_prevu: 100, montant_engage: 40 });
    const b = line({ montant_prevu: -200 });
    const s = budget(a, b, move(a, b, 150));
    expect(s.lines[0]!.overruns).toEqual(['committed']);
    expect(lineAlertText(s.lines[0]!)).toBe('Dépassement (commandé)');
    expect(s.alerts.filter((x) => x.itemId === null).map((x) => x.message)).toEqual([expect.stringContaining('le total commandé (40,00 €) dépasse le total prévu (−100,00 €)')]);
    expect(budget(b).alerts.filter((x) => x.itemId === null)).toEqual([]);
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

/* Relecture d'ensemble, registres-2 : la même dépense était en 01/2027 sur la courbe et en 2026 (ou « Sans année ») dans les tableaux. */
describe('année du prévu : « Paiement prévu le », sinon date de la ligne, partout', () => {
  const rows = (s: ReturnType<typeof budget>) => s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned, g.totals.committed, g.totals.actual, g.forecast]);
  /** Méthode qui a aussi une fin de ligne et une répartition par année. */
  const withSplit = (change: (cfg: BudgetTypeConfig) => void = () => undefined) => {
    const d = structuredClone(def) as MethodDefinition;
    d.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields.push({ key: 'fin_ligne', label: 'Fin de la ligne', type: 'date' }, { key: 'repartition', label: 'Répartition prévue', type: 'text' });
    const cfg = (d.modules!.finance as { budget: { types: BudgetTypeConfig[] } }).budget.types[0]!;
    Object.assign(cfg, { endDateField: 'fin_ligne', plannedSplitField: 'repartition' });
    change(cfg);
    return { d, cfg, run: (...items: Item[]) => computeBudget(d, resolveFinanceConfig(d), items) };
  };

  it('une dépense prévue en 2028, sans date de commande, compte en 2028 comme sur la courbe', () => {
    const s = budget(line({ montant_prevu: 2500, date_prevue: '2028-02-10' }));
    expect(rows(s)).toEqual([['2028', 1, 2500, 0, 0, 2500]]);
    expect(budgetLineYearsText(s.lines[0]!)).toBe('2028');
    const c = computeBudgetCurve(s, '2027-12-15')!;
    expect([c.months.at(-1), c.planned.at(-1), c.forecast.at(-1)]).toEqual(['2028-02', 2500, 2500]);
  });

  it('commandée en 2026, à payer en 2027 : le prévu et le coût final en 2027, le commandé et le payé gardent leur date', () => {
    const s = budget(line({ montant_prevu: 55000, montant_engage: 33500, montant_realise: 21000, date_commande: '2026-12-04', date_prevue: '2027-01-13' }));
    expect(rows(s)).toEqual([
      ['2026', 0, 0, 33500, 21000, 0],
      ['2027', 1, 55000, 0, 0, 33500],
    ]);
    // Fin 2026, la courbe et le tableau disent le même cumul.
    const c = computeBudgetCurve(s, '2027-02-01')!;
    expect([c.planned[0], c.committed[0], c.actual[0]]).toEqual([0, 33500, 21000]);
    const text = s.outlook!.explanations.find((e) => e.key === 'by_year')!.text;
    expect(text).toContain('« Paiement prévu le »');
  });

  it('un commandé sans date de commande reste « Sans année », comme il reste hors de la courbe ; les sommes égalent les totaux', () => {
    const s = budget(line({ montant_prevu: 100, montant_engage: 80, date_prevue: '2027-01-13' }), line({ montant_prevu: 40, date_commande: '2026-05-01' }), line({ montant_prevu: 7 }));
    expect(rows(s)).toEqual([
      ['2026', 1, 40, 0, 0, 40],
      ['2027', 1, 100, 0, 0, 80],
      ['Sans année', 1, 7, 80, 0, 7],
    ]);
    expect(computeBudgetCurve(s, '2026-06-01')!.undated).toEqual({ planned: 7, committed: 80, actual: 0 });
    const sum = (k: 'planned' | 'committed') => s.outlook!.byYear.reduce((t, g) => t + g.totals[k], 0);
    expect([sum('planned'), sum('committed')]).toEqual([s.totals.planned, s.totals.committed]);
  });

  it('une répartition par année reste prioritaire ; elle peut citer l’année du paiement prévu', () => {
    const { d, cfg, run } = withSplit();
    const l = line({ montant_prevu: 1000, date_commande: '2026-11-02', date_prevue: '2027-03-01', repartition: '2026 : 300 ; 2027 : 600' });
    const s = run(l);
    expect(s.lines[0]!.plannedSplitIssue).toBeNull();
    expect(s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned])).toEqual([['2026', 0, 300], ['2027', 1, 600], ['Non réparti', 0, 100]]);
    expect(plannedSplitEntries(d.objectTypes.find((t) => t.key === 'ligne_budgetaire'), cfg, l.fields)).toHaveLength(2);
    expect(run(line({ montant_prevu: 1000, date_commande: '2026-11-02', date_prevue: '2027-03-01', repartition: '2029 : 300' })).lines[0]!.plannedSplitIssue).toBe('unreadable');
  });

  it('une ligne sur deux ans dont le paiement est prévu en 2027 : tout le prévu en 2027, plus rien de « Non réparti »', () => {
    const s = withSplit().run(line({ montant_prevu: 1000, montant_engage: 400, date_commande: '2026-11-02', fin_ligne: '2027-12-31', date_prevue: '2027-03-01' }));
    expect(s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned, g.totals.committed])).toEqual([['2027', 1, 1000, 0], ['Année non connue', 0, 0, 400]]);
  });

  it('une méthode sans date de paiement prévu ne change pas : la date de la ligne seule compte', () => {
    const { run } = withSplit((cfg) => delete cfg.plannedDateField);
    const s = run(line({ montant_prevu: 55000, montant_engage: 100, date_commande: '2026-12-04', date_prevue: '2027-01-13' }), line({ montant_prevu: 9, date_prevue: '2027-01-13' }));
    expect(rows(s)).toEqual([['2026', 1, 55000, 100, 0, 100], ['Sans année', 1, 9, 0, 0, 9]]);
    expect(s.outlook!.explanations.find((e) => e.key === 'by_year')!.text).toMatch(/^Chaque ligne compte pour l’année civile de sa date/);
  });

  it('export : « Date », « Paiement prévu le » et « Année » côte à côte, aussi quand aucune ligne n’a de date de commande', () => {
    const table = (s: ReturnType<typeof budget>) => budgetExportDocument({ summary: s, projectName: 'Projet', projectCode: null, today: '2026-12-24', footer: '' }).doc.tables.find((t) => /^Lignes/.test(t.heading ?? ''))!;
    const both = table(budget(line({ montant_prevu: 1, date_commande: '2026-12-04', date_prevue: '2027-01-13' })));
    const at = both.columns.indexOf('Date');
    expect(both.columns.slice(at, at + 3)).toEqual(['Date', 'Paiement prévu le', 'Année']);
    expect(both.rows[0]!.slice(at, at + 3)).toEqual(['04/12/2026', '13/01/2027', '2027']);
    const only = table(budget(line({ montant_prevu: 1, date_prevue: '2028-02-10' })));
    expect(only.rows[0]![only.columns.indexOf('Année')]).toBe('2028');
  });
});
