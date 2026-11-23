/**
 * BAO-8, étape 2 (CH-160) — l'option des cellules typées de `printWorkbook` est **additive** : sans elle, le classeur du
 * tableau de bord et celui du portefeuille (BAO-16) sont égaux **à l'octet** à ceux d'avant l'option. Les empreintes
 * ci-dessous ont été relevées sur l'arbre `0e4d750c`, avant toute modification de `print-workbook.ts`, avec les mêmes
 * documents (règles pures de BAO-16, entrées fixes, mention de production fixe).
 */
import { createHash } from 'node:crypto';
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

/** Empreinte des parties du classeur (noms et textes, dans l'ordre rendu). */
const digest = (doc: PrintDocument, sheetName?: string) => {
  const h = createHash('sha256');
  for (const p of printWorkbook(doc, sheetName).parts) h.update(`${p.name}\n${p.text}\n`);
  return h.digest('hex');
};

/** Relevées sur `0e4d750c`, avant l'option (voir l'en-tête). */
const BEFORE = {
  // Empreinte relevée de nouveau à l'intégration D-267 (coordination) : BAO-7 (`593ba067`) fait dire « non lue » à la météo d'un
  // document sans section météo ; c'est le document qui change, pas la brique (prouvé avec `print-workbook.ts` de `0e4d750c`).
  dashboard: 'af062cfa821ea0226d52a79a36f01dfde6342c2f5dcc0a70316514245cb3ff0e',
  portfolio: 'cd27611d6ae20ff5563bc5a55ad141d04337e6f76a3e681dcd6e2a902674a802',
};

describe('BAO-8 — classeurs des autres appelants inchangés à l’octet (CH-160)', () => {
  it('tableau de bord (budget et valeurs de son graphique compris)', () => {
    const doc = dashboardDoc();
    expect(doc.figures?.filter((f) => f.kind === 'chart')).toHaveLength(1);
    expect(doc.tables.some((t) => t.heading === 'Budget')).toBe(true);
    expect(digest(dashboardDoc(), 'Tableau de bord')).toBe(BEFORE.dashboard);
  });
  it('portefeuille', () => {
    expect(digest(portfolioDoc(), 'Portefeuille')).toBe(BEFORE.portfolio);
  });
});
