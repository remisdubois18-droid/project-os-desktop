/**
 * BAO-8 (CH-160 ; essai revu à l'étape 3, D-268) — l'option des cellules typées de `printWorkbook` est **additive** : sans
 * elle, le classeur du tableau de bord et celui du portefeuille (BAO-16) sont égaux **à l'octet** à ceux de la brique d'avant
 * l'option. La référence n'est plus une empreinte fixe (relevée deux fois quand le *document* a changé, cause BAO-7) : c'est
 * la brique d'avant l'option elle-même, figée dans `tests/fixtures/avant-ch160/print-workbook.ts` (copie exacte de
 * `c805f825`), appelée sur les mêmes documents.
 */
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument } from '../../src/core/documents/dashboard-print';
import type { PrintDocument } from '../../src/core/documents/print-html';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { portfolioPrintDocument } from '../../src/core/documents/portfolio-print';
import { withRecommendedFinance } from '../../src/core/finance';
import { printWorkbook as printWorkbookBefore } from '../fixtures/avant-ch160/print-workbook';
import { simpleMethod } from '../../src/core/methods/builtin';

const TODAY = '2031-02-01';
const def: MethodDefinition = withRecommendedFinance(simpleMethod);
const budget: BudgetSummary = {
  configured: true,
  issues: [],
  currency: 'EUR',
  measures: [
    { key: 'planned', label: 'Prévu', available: true },
    { key: 'committed', label: 'Engagé', available: true },
    { key: 'actual', label: 'Réalisé', available: true },
  ],
  totals: { planned: 17000, committed: 13500.5, actual: 2000 },
  variances: { committed: 3499.5, actual: 15000 },
  envelope: { label: 'Enveloppe', value: 20000 },
  lines: [],
  byCategory: [],
  byState: [],
  alerts: [{ level: 'warning', message: 'Engagé =1+1 proche du prévu', itemId: null }],
  explanations: [],
  types: [],
};

function dashboardDoc(): PrintDocument {
  const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
  return dashboardPrintDocument({
    projectName: 'Refonte =SOMME(A1)',
    projectCode: 'P-1',
    today: TODAY,
    projectActive: true,
    def,
    cockpit: computeCockpit(def, [], TODAY),
    items: [],
    cards: plan.cards,
    omitted: plan.omitted,
    footer: 'Produit par Project OS le 1 février 2031 à 10:00',
    budget,
    budgetChart: true,
  } as Parameters<typeof dashboardPrintDocument>[0]);
}

const tabs = Object.fromEntries(['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget', 'dependencies', 'lastActivity'].map((k) => [k, 'cockpit'])) as PortfolioProjectRow['tabs'];
const row = (over: Partial<PortfolioProjectRow>): PortfolioProjectRow => ({
  projectId: 'p1',
  code: 'P1',
  program: null,
  direction: null,
  name: 'Projet',
  status: 'active',
  methodKey: 'm',
  methodName: 'Méthode',
  methodVersion: '1.0.0',
  phase: { applicable: false, reason: 'Sans objet : la méthode n’a pas d’étapes.' },
  nextMilestone: { applicable: true, value: { label: 'Recette', date: '2031-03-01', late: false, item: null, source: 'item' } },
  progress: { applicable: true, value: { done: 1, counted: 4, ratio: 0.25, byType: [] } },
  overdue: { applicable: true, value: [] },
  blocked: { applicable: false, reason: 'La méthode ne connaît pas d’état bloqué.' },
  pendingDecisions: { applicable: true, value: [] },
  risks: { applicable: false, reason: 'Sans objet : la méthode n’a pas de registre des risques.' },
  budget: { applicable: true, value: { currency: 'CHF', planned: 1000, committed: 250, actual: null, overrun: false, alerts: [] } },
  dependencyConflicts: 0,
  lastActivity: null,
  tabs,
  ...over,
});

function portfolioDoc(): PrintDocument {
  const rows = [row({}), row({ projectId: 'p2', code: 'P2', name: '=1+1' })];
  const overview: PortfolioOverview = { today: TODAY, includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: ['Règle A'] };
  return portfolioPrintDocument({ overview, rows, footer: 'Produit par Project OS le 1 février 2031 à 10:00' });
}

/** Parties du classeur (noms et textes, dans l'ordre rendu), comparées une à une : octets égaux. */
const partsOf = (wb: { parts: { name: string; text: string }[] }) => wb.parts.map((p) => ({ name: p.name, bytes: Buffer.from(p.text, 'utf8').toString('hex') }));

describe('BAO-8 — classeurs des autres appelants inchangés à l’octet (CH-160)', () => {
  it('tableau de bord (budget et valeurs de son graphique compris)', () => {
    const doc = dashboardDoc();
    expect(doc.figures?.filter((f) => f.kind === 'chart')).toHaveLength(1);
    expect(doc.tables.some((t) => t.heading === 'Budget')).toBe(true);
    const now = printWorkbook(dashboardDoc(), 'Tableau de bord');
    const before = printWorkbookBefore(dashboardDoc(), 'Tableau de bord');
    expect(partsOf(now)).toEqual(partsOf(before));
    expect({ ...now, parts: [] }).toEqual({ ...before, parts: [] });
    expect(now.parts.find((p) => p.name === 'xl/worksheets/sheet1.xml')!.text).toContain('Budget');
  });
  it('portefeuille', () => {
    const now = printWorkbook(portfolioDoc(), 'Portefeuille');
    const before = printWorkbookBefore(portfolioDoc(), 'Portefeuille');
    expect(partsOf(now)).toEqual(partsOf(before));
    expect({ ...now, parts: [] }).toEqual({ ...before, parts: [] });
    expect(now.parts.length).toBeGreaterThan(3);
  });
});
