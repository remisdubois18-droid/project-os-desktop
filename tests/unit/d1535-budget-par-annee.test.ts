/** D-1535 à D-1538 : budget de tous les projets par année, argent par année, rangement « Année du budget », période et totaux des rapports. */
import { describe, expect, it } from 'vitest';
import { reportWidgetSchema, type ReportReading, type ReportWidget } from '../../src/core/contracts/api/portfolio-reports';
import type { ProjectBudgetYears } from '../../src/core/contracts/api/portfolio-budget';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { budgetYearsPrintDocument } from '../../src/core/documents/budget-years-print';
import { widgetTables } from '../../src/core/documents/report-print';
import { sumAmounts } from '../../src/core/finance/format';
import { projectBudget } from '../../src/core/finance/project-budget';
import { incomeBalance, incomeByYear, incomeOverview, resolveIncomeConfig, withRecommendedIncome } from '../../src/core/income';
import { simpleMethod } from '../../src/core/methods/builtin';
import { BUDGET_YEAR_LABELS, budgetYearCurrencies, budgetYearsOf, budgetYearTable, projectBudgetYears } from '../../src/core/portfolio/budget-years';
import { monthLabel, quarterOf } from '../../src/core/portfolio/months';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { filterLabel, reportRows, runReport, type ReportFact } from '../../src/core/portfolio/reporting';
import { settle } from '../../src/core/portfolio/settle-chart';

const TODAY = '2026-12-31';
const def: MethodDefinition = withRecommendedIncome({ ...simpleMethod, key: 'test.d1535', version: '1.0.0' });
const config = resolveIncomeConfig(def).config!;
let n = 0;
const make = (typeKey: string, state: string | null, fields: FieldValues): Item => {
  n += 1;
  return { id: `i${n}`, ref: `X-${n}`, title: `Élément ${n}`, typeKey, projectId: 'p', rev: 1, state, fields, deletedAt: null } as unknown as Item;
};
const line = (fields: FieldValues) => make('ligne_budgetaire', simpleMethod.workflows.find((w) => w.key === simpleMethod.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.workflow)?.initial ?? null, fields);
const fund = (state: string, montant: number | null) => make('financement', state, montant === null ? {} : { montant });
const sum = (f: Item | null, state: string, fields: FieldValues) => make('somme_a_recevoir', state, { ...(f ? { financement: f.id } : {}), ...fields });
const add = (list: readonly (number | null)[]) => sumAmounts(list.map((v) => v ?? 0));

describe('argent par année (D-1536)', () => {
  it('reçu à l’année d’arrivée, attendu à l’année prévue ; ce que les lignes ne couvrent pas n’a pas d’année', () => {
    const f = fund('accorde', 1000);
    const o = incomeOverview(def, config, [f, sum(f, 'recue', { montant: 300, deja_recu: 300, attendue_le: '2025-11-01', recue_le: '2026-01-15' }), sum(f, 'demandee', { montant: 500, attendue_le: '2027-03-01' })], TODAY);
    expect(incomeByYear(o)).toEqual([
      { year: 2026, received: 300, remaining: 0, granted: 300 },
      { year: 2027, received: 0, remaining: 500, granted: 500 },
      { year: null, received: 0, remaining: 200, granted: 200 },
    ]);
  });

  it('quelles que soient les lignes, chaque colonne redonne les totaux du projet', () => {
    // Suite reproductible de cas mêlés : statuts, dates absentes, trop reçu, avoirs, financement refusé ou sans montant.
    let seed = 7;
    const rnd = (max: number) => ((seed = (seed * 48271) % 2147483647) % max);
    const pick = <T>(list: readonly T[]): T => list[rnd(list.length)]!;
    for (let c = 0; c < 400; c += 1) {
      const items: Item[] = [];
      for (let i = 0; i <= rnd(3); i += 1) {
        const f = pick([null, fund(pick(['accorde', 'demande', 'refuse', 'solde']), pick([null, 0, 1000, 333.33]))]);
        if (f) items.push(f);
        for (let j = 0; j < rnd(5); j += 1) {
          const date = () => pick([undefined, '2025-05-01', '2026-06-01', '2027-07-01']);
          const [expected, got] = [date(), date()];
          items.push(sum(f, pick(['prevue', 'demandee', 'recue']), { montant: pick([100, 250.1, 700, -50]), ...(rnd(2) ? { deja_recu: pick([0, 40.2, 900, -50]) } : {}), ...(expected ? { attendue_le: expected } : {}), ...(got ? { recue_le: got } : {}) }));
        }
      }
      const o = incomeOverview(def, config, items, TODAY);
      const years = incomeByYear(o);
      expect([add(years.map((y) => y.received)), add(years.map((y) => y.remaining)), add(years.map((y) => y.granted))], `cas ${c}`).toEqual([o.totals.received, o.totals.remaining, o.totals.granted]);
    }
  });
});

const project = (projectId: string, items: Item[], over: Partial<ProjectBudgetYears> = {}): ProjectBudgetYears => ({ projectId, code: null, name: projectId, program: null, ...projectBudgetYears(def, items, {}, TODAY), ...over });
const alpha = () => {
  const f = fund('accorde', 4000);
  return [line({ montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, date_prevue: '2026-05-01' }), line({ montant_prevu: 5000, date_prevue: '2027-02-01' }), line({ montant_prevu: 700 }), f, sum(f, 'demandee', { montant: 4000, attendue_le: '2027-06-01' })];
};

describe('budget de tous les projets par année (D-1535)', () => {
  it('les montants d’un projet sont ceux de son budget, et le reste à financer celui de son bilan', () => {
    const items = alpha();
    const b = projectBudget(def, items, {});
    const p = projectBudgetYears(def, items, {}, TODAY);
    for (const m of ['planned', 'committed', 'actual'] as const) expect(add(p.rows.map((r) => r.amounts[m])), m).toBe(b.totals[m]);
    expect(add(p.rows.map((r) => r.amounts.toFund))).toBe(incomeBalance(incomeOverview(def, config, items, TODAY), b)!.toFund);
    expect(p.rows.map((r) => r.key).at(-1)).toBe('');
  });

  it('additionne par année, garde chaque projet, et dit ce qui manque', () => {
    const list = [project('Alpha', alpha()), project('Beta', [line({ montant_prevu: 100, date_prevue: '2027-01-01' })]), project('Vide', []), project('TTC', [line({ montant_prevu: 9, date_prevue: '2027-01-01' })], { currency: '€ TTC' })];
    expect(budgetYearCurrencies(list)).toHaveLength(2);
    const t = budgetYearTable(list, list[0]!.currency);
    const y = t.groups.find((g) => g.key === '2027')!;
    expect([y.amounts.planned, y.amounts.expected, y.amounts.toFund, y.lines.map((l) => l.project.name)]).toEqual([5100, 4000, 1100, ['Alpha', 'Beta']]);
    expect(t.totals.planned).toBe(15800);
    expect([t.notes, t.elsewhere]).toEqual([['1 projet n’a aucun montant.'], expect.stringMatching(/^1 projet compte dans une autre devise/)]);
    // Le fichier a tous les tableaux : chaque remarque y dit sa devise.
    const { doc } = budgetYearsPrintDocument({ projects: list, program: null, includeClosed: false, today: TODAY, footer: '' });
    expect(doc.tables.at(-1)!.rows[0]).toEqual(['€ : 1 projet n’a aucun montant.']);
    expect(JSON.stringify(doc)).not.toContain('autre devise');
  });

  it('sans argent à recevoir, les colonnes d’argent ne se montrent pas', () => {
    const plain = { ...project('Alpha', [line({ montant_prevu: 5, date_prevue: '2026-01-01' })]), income: false };
    expect(budgetYearTable([plain], plain.currency).measures).toEqual(['planned', 'committed', 'actual']);
  });

  it('le fichier dit les mêmes nombres que l’écran', () => {
    const list = [project('Alpha', alpha())];
    const { doc, typed } = budgetYearsPrintDocument({ projects: list, program: null, includeClosed: false, today: TODAY, footer: '' });
    const t = budgetYearTable(list, list[0]!.currency);
    expect(doc.tables[0]!.columns).toEqual(['Année', 'Projets', ...t.measures.map((m) => BUDGET_YEAR_LABELS[m])]);
    expect(typed.tables[0]!.at(-1)!.slice(2)).toEqual(t.measures.map((m) => ({ kind: 'amount', value: t.totals[m], currency: t.currency })));
    expect(doc.tables.map((x) => x.rows.length)).toEqual(typed.tables.map((x) => x!.length));
  });
});

/* ------------------------------------------------------------------ Rapports */

const k = (key: string, label = key) => ({ key, label });
const own = (id: string, items: Item[], over: Partial<ReportFact> = {}): ReportFact => {
  const b = projectBudget(def, items, {});
  const amount = (m: 'planned' | 'committed' | 'actual') => (b.totals[m] !== 0 ? b.totals[m] : null);
  return { source: 'projects', id, projectId: id, ref: null, title: id, project: id, due: null, late: 0, blocked: 0, done: 0, counted: 0, dims: { project: k(id), program: null }, nums: { planned: amount('planned'), committed: amount('committed'), actual: amount('actual') }, currency: '€', budgetYears: () => budgetYearsOf(b), ...over };
};
const w = (over: Partial<ReportWidget> = {}): ReportWidget => ({ id: 'a', title: '', kind: 'table', source: 'projects', measures: ['planned', 'committed', 'actual'], group: 'budget_year', split: null, filters: [], wide: false, ...over });
const one = (facts: ReportFact[], widget: ReportWidget, reading: ReportReading[] = []) => runReport(facts, emptyReport('€', [widget]), reading).widgets[0]!;
const table = (r: ReturnType<typeof one>) => r.groups.map((g) => [g.label, ...g.values]);

describe('rangement « Année du budget » (D-1537)', () => {
  const facts = () => [own('Alpha', alpha()), own('Beta', [line({ montant_prevu: 100, date_prevue: '2027-01-01' })]), own('Vide', [])];

  it('donne les années et les montants du budget des projets ; le total ne change pas', () => {
    const list = facts();
    const r = one(list, w());
    const screen = budgetYearTable([project('Alpha', alpha()), project('Beta', [line({ montant_prevu: 100, date_prevue: '2027-01-01' })])], '€');
    expect(r.groups.map((g) => [g.label, g.values[0]])).toEqual(screen.groups.map((g) => [g.label, g.amounts.planned]));
    expect(r.totals).toEqual(one(list, w({ group: 'project' })).totals);
    expect(r.count).toBe(2);
    expect(r.notes).toContain('1 projet sans aucun montant de budget.');
  });

  it('une année choisie ne garde que ses montants, dans tous les encarts du budget et dans leurs lignes', () => {
    const list = facts();
    const reading: ReportReading[] = [{ dim: 'budget_year', keys: ['2027'], source: 'projects' }];
    expect(one(list, w({ group: 'project', measures: ['planned'] }), reading).totals).toEqual([5100]);
    const count = one(list, w({ group: 'project', measures: ['count'] }), reading);
    expect([count.totals, count.ignored]).toEqual([[3], ['budget_year']]);
    const all = reportRows(list, emptyReport('€', [w({ measures: ['planned'] })]), [], 'a')!;
    expect(all.rows.map((x) => [x.title, x.values[0]]).sort()).toEqual([['Alpha', 15700], ['Beta', 100]]);
    const year = reportRows(list, emptyReport('€', [w({ measures: ['planned'] })]), [], 'a', '2027')!;
    expect(year.rows.map((x) => [x.title, x.values[0]]).sort()).toEqual([['Alpha', 5000], ['Beta', 100]]);
  });

  it('une mesure jamais saisie reste absente ; une année sans ligne garde son nom', () => {
    const list = [own('Beta', [line({ montant_prevu: 100, date_prevue: '2027-01-01' })])];
    expect(table(one(list, w()))).toEqual([['2027', 100, null, null]]);
    const run = runReport(list, emptyReport('€', [w({ filters: [{ dim: 'budget_year', keys: ['2031'] }] })]), []);
    expect(run.widgets[0]!.notes[0]).toBe('Seulement : 2031.');
    expect([filterLabel(run, 'budget_year', '2031'), filterLabel(run, 'budget_year', '')]).toEqual(['2031', 'Sans année']);
  });

  it('ne se mélange pas à un nombre qui n’a pas d’année', () => {
    expect(reportWidgetSchema.safeParse(w({ measures: ['count'] })).success).toBe(false);
    expect(settle(w({ measures: ['planned', 'count'] })).group).toBe('project');
    expect(settle(w({ kind: 'bar' })).group).toBe('budget_year');
  });
});

describe('période et totaux (D-1538)', () => {
  const at = (id: string, m: string | null, person = 'Ana'): ReportFact => ({ source: 'items', id, projectId: 'P', ref: id, title: id, project: 'P', due: null, late: 0, blocked: 0, done: 0, counted: 1, nums: {}, currency: null, dims: { due_month: m ? k(m) : null, person: k(person) } });
  const due = (over: Partial<ReportWidget> = {}) => w({ source: 'items', measures: ['count'], group: 'due_month', ...over });

  it('mois, trimestre ou année au choix ; un trimestre rend ses mois', () => {
    const list = [at('1', '2026-02'), at('2', '2026-05'), at('3', '2026-11')];
    expect(table(one(list, due({ period: 'year' })))).toEqual([['2026', 3]]);
    const q = one(list, due({ period: 'quarter' }));
    expect(q.title).toBe('Éléments par trimestre de l’échéance');
    expect(table(q)).toEqual([['1er trim. 2026', 1], ['2e trim. 2026', 1], ['3e trim. 2026', 0], ['4e trim. 2026', 1]]);
    expect(reportRows(list, emptyReport('€', [due({ period: 'quarter' })]), [], 'a', '2026-T2')!.rows.map((x) => x.id)).toEqual(['2']);
    expect(one(list, due({ group: 'person' }), [{ dim: 'due_month', keys: ['2026-T4'] }]).totals).toEqual([1]);
    expect([quarterOf('2026-01'), quarterOf('2026-12'), monthLabel('2026-T3')]).toEqual(['2026-T1', '2026-T4', '3e trim. 2026']);
  });

  it('mois par mois au-delà de deux ans, et trop long se dit', () => {
    const long = [at('1', '2024-01'), at('2', '2026-12')];
    expect(one(long, due()).groups).toHaveLength(3);
    expect(one(long, due({ period: 'month' })).groups).toHaveLength(36);
    const over = one([at('1', '2010-01'), at('2', '2026-12')], due({ period: 'month' }));
    expect([over.groups.length, over.notes]).toEqual([17, ['Dates trop éloignées pour être montrées mois par mois.']]);
  });

  it('la période suit le rangement par mois', () => {
    expect(settle(due({ period: 'quarter' })).period).toBe('quarter');
    expect('period' in settle(due({ period: 'quarter', group: 'person' }))).toBe(false);
    expect(reportWidgetSchema.safeParse(due({ period: 'quarter', group: 'person' })).success).toBe(false);
  });

  it('un tableau détaillé additionne ses rangées et ses colonnes, à l’écran comme dans le fichier', () => {
    const list = [at('1', '2026-01'), at('2', '2026-01', 'Luc'), at('3', '2026-02')];
    const widget = due({ split: 'person' });
    const r = one(list, widget);
    expect([r.groups.map((g) => g.total), r.seriesTotals, r.totals]).toEqual([[2, 1], [2, 1], [3]]);
    expect(widgetTables(widget, r, '€')[0]).toMatchObject({ columns: ['Mois de l’échéance', 'Ana', 'Luc', 'Ensemble'], rows: [['janv. 2026', '1', '1', '2'], ['févr. 2026', '1', '0', '1'], ['Ensemble', '2', '1', '3']] });
  });
});
