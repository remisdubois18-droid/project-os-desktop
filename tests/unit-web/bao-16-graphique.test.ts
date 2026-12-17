/**
 * BAO-16, relance D-264/D-265, étape E5 (UC-15) — même modèle du graphique du budget à l'écran et dans le fichier.
 * - `budgetCockpitChartModel` est **déplacé** dans le noyau (Demande BAO-16-R4) : l'encart l'importe (même fonction, plus
 *   aucune définition dans l'écran) ; le tableau équivalent de l'écran (`ChartTable`, rendu statique) et celui du fichier
 *   (`chartTable` du noyau) ont les mêmes en-têtes et les mêmes cellules ; palette du fichier = jetons clairs de l'écran.
 * - Boîte « Exporter… » : `budgetChart` demandé seulement si l'encart « Budget » est affiché et que le compte lit
 *   `finance.budget` ; la note « Les graphiques ne sont pas dans le fichier… » a disparu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardExportSection } from '../../src/core/contracts/api/documents-exports';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DashboardOverlay } from '../../src/core/ui/layout';

const state: { allowed: Set<string> } = { allowed: new Set() };
const calls: { method: string; params: unknown }[] = [];
vi.mock('../../src/renderer/api/client', () => ({ call: async (method: string, params: unknown) => (calls.push({ method, params }), {}) }));
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  permissionFor: async (m: string) => (state.allowed.has(m) ? 'yes' : 'no'),
}));

const core = await import('../../src/core/documents/chart-svg');
const screen = await import('../../src/renderer/features/finance/BudgetCockpitChart');
const { tableRows, valueText } = await import('../../src/renderer/components/chart/model');
const { dashboardExportPlan, dashboardPrintDocument } = await import('../../src/core/documents/dashboard-print');
const { computeCockpit } = await import('../../src/core/domain/cockpit');
const { dashboardExportSections, dashboardExportText, sendDashboardExport, shownSections, DASHBOARD_SECTION_METHODS } = await import('../../src/renderer/components/print/DashboardExportButton');
const { withRecommendedFinance } = await import('../../src/core/finance');
const { BUILTIN_METHODS } = await import('../../src/core/methods/builtin');

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

const summary = (over: Partial<BudgetSummary> = {}): BudgetSummary => ({
  configured: true,
  issues: [],
  currency: 'EUR',
  measures: [
    { key: 'planned', label: 'Prévu', available: true },
    { key: 'committed', label: 'Engagé', available: true },
    { key: 'actual', label: 'Réalisé', available: true },
  ],
  totals: { planned: 17000, committed: 13500.5, actual: -250 },
  variances: { committed: 3500, actual: 17000 },
  envelope: { label: 'Enveloppe', value: 20000 },
  lines: [],
  byCategory: [],
  byState: [],
  alerts: [],
  explanations: [],
  types: [],
  ...over,
});

beforeEach(() => {
  state.allowed = new Set();
  calls.length = 0;
});

describe('E5 — un seul modèle du graphique du budget (Demande BAO-16-R4)', () => {
  it('l’encart emploie la fonction du noyau ; l’écran n’en garde aucune définition', () => {
    expect(screen).not.toHaveProperty('budgetCockpitChartModel');
    const src = fs.readFileSync('src/renderer/features/finance/BudgetCockpitChart.tsx', 'utf8');
    expect(src).not.toMatch(/function budgetCockpitChartModel|categoryTones|Totaux du budget/);
    expect(src).toContain("from '../../../core/documents/chart-svg'");
  });

  it('même rendu à l’écran : tableau équivalent de l’encart = tableau du fichier (en-têtes et cellules)', () => {
    for (const s of [summary(), summary({ envelope: null }), summary({ currency: '€', measures: summary().measures.map((m, i) => ({ ...m, available: i !== 1 })) })]) {
      const model = core.budgetCockpitChartModel(s);
      const html = renderToStaticMarkup(createElement(screen.BudgetCockpitChart, { summary: s }));
      const head = [...html.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
      const body = [...html.matchAll(/<tr><th scope="row">([^<]*)<\/th>((?:<td[^>]*>[^<]*<\/td>)+)<\/tr>/g)].map((m) => [m[1], ...[...m[2]!.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((x) => x[1])]);
      const file = core.chartTable(core.checkChartModel(model));
      expect(head).toEqual(file.columns);
      expect(body).toEqual(file.rows);
      expect(tableRows(model).map((r) => [r.label, ...r.cells])).toEqual(file.rows);
    }
  });

  it('mêmes textes de valeurs que l’écran pour chaque unité', () => {
    for (const unit of [{ kind: 'amount', currency: 'EUR' }, { kind: 'percent' }, { kind: 'count', label: 'points' }] as const) {
      for (const v of [0, 12.5, -3, 1234567.891, 99.5]) expect(core.chartValueText(unit, v)).toBe(valueText(unit, v));
    }
  });

  it('palette du fichier : les jetons clairs `--chart-*` de l’écran', () => {
    const css = fs.readFileSync('src/renderer/styles.css', 'utf8');
    const light = css.slice(0, css.indexOf('--chart-decal'));
    for (const tone of core.CHART_TONES) expect(light).toContain(`--chart-${tone}: ${core.CHART_PALETTE[tone]};`);
  });

  it('même modèle à l’écran et dans le fichier : la figure du tableau de bord est celle de l’encart', () => {
    const def: MethodDefinition = withRecommendedFinance(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple' && m.version === '1.11.0')!) // base sans budget (D-390);
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    const s = summary();
    const d = dashboardPrintDocument({ projectName: 'P', projectCode: null, today: '2031-02-01', projectActive: true, def, cockpit: computeCockpit(def, [], '2031-02-01'), items: [], cards: plan.cards, omitted: plan.omitted, budget: s, budgetChart: true, footer: 'f' });
    expect(d.figures).toHaveLength(1);
    expect((d.figures![0] as { chart: unknown }).chart).toEqual(core.budgetCockpitChartModel(s));
  });
});

describe('E5 — boîte « Exporter… » du tableau de bord', () => {
  const def: MethodDefinition = withRecommendedFinance(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple' && m.version === '1.11.0')!) // base sans budget (D-390);
  const overlay = (hidden: string[]): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: def.key, seenMethodVersion: def.version, order: [], hidden, known: [] });

  it('`budgetChart` lu par `finance.budget`, demandé seulement si l’encart est affiché et le budget lisible', async () => {
    expect(DASHBOARD_SECTION_METHODS.budgetChart).toBe('finance.budget');
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    expect(await dashboardExportSections(plan, 'p')).not.toContain('budgetChart');
    state.allowed = new Set(['finance.budget']);
    expect(await dashboardExportSections(plan, 'p')).toEqual(expect.arrayContaining(['budget', 'budgetChart']));
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: overlay(['module:finance']), methodVersion: def.version });
    expect(await dashboardExportSections(hidden, 'p')).not.toContain('budgetChart');
  });

  const NOTE = 'Le graphique du budget est dans le PDF, suivi de son tableau de valeurs ; dans le classeur Excel, ses valeurs sont un tableau.';

  it('la note « Les graphiques ne sont pas dans le fichier » a disparu ; le graphique du budget est annoncé avec l’encart', async () => {
    state.allowed = new Set(['finance.budget']);
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    const shown = dashboardExportText(plan, await dashboardExportSections(plan, 'p'));
    expect(shown.notes.join(' ')).not.toMatch(/graphiques ne sont pas/i);
    expect(shown.notes).toContain(NOTE);
    const hiddenPlan = dashboardExportPlan({ def, moduleData: {}, overlay: overlay(['module:finance']), methodVersion: def.version });
    const hidden = dashboardExportText(hiddenPlan, await dashboardExportSections(hiddenPlan, 'p'));
    expect(hidden.notes.join(' ')).not.toMatch(/graphique/i);
  });

  // Relance 3 (relecture de niveau 3 d'E5, m3) : la note suit les lectures **envoyées** au serveur (`dashboardExportSections`,
  // même plan, mêmes droits), jamais la seule présence de l'encart.
  it('m3 — compte sans lecture du budget : la boîte n’annonce pas le graphique ; avec la lecture, elle l’annonce', async () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    expect(plan.cards.some((c) => c.kind === 'module' && c.key === 'finance')).toBe(true);
    state.allowed = new Set(['phases.overview', 'risks.register']);
    const without = dashboardExportText(plan, await dashboardExportSections(plan, 'p'));
    expect(without.notes.join(' ')).not.toMatch(/graphique/i);
    state.allowed = new Set(['finance.budget']);
    expect(dashboardExportText(plan, await dashboardExportSections(plan, 'p')).notes).toContain(NOTE);
    // Sections reçues sans `budgetChart` (lecture refusée) : pas de note, quel que soit l'encart affiché.
    expect(dashboardExportText(plan, ['budget']).notes).not.toContain(NOTE);
  });

  // Relance 4 (m6) : les sections sont relues au clic ; la boîte suit les sections réellement envoyées.
  it('m6 — droit du budget perdu après l’affichage : au clic, ni `budgetChart`, ni appel refusé, ni note du graphique', async () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    state.allowed = new Set(['finance.budget', 'phases.overview', 'risks.register']);
    const shownBefore = await dashboardExportSections(plan, 'p');
    expect(shownBefore).toContain('budgetChart');
    state.allowed = new Set(['phases.overview', 'risks.register']); // rôle retiré pendant que l'écran est ouvert
    const seen: (readonly DashboardExportSection[])[] = [];
    await sendDashboardExport(plan, { id: 'p' }, { format: 'pdf', targetPath: '/x.pdf', overwrite: false }, (s) => seen.push(s));
    const sent = calls.find((c) => c.method === 'documents.exportDashboard')!.params as { sections: string[] };
    expect(sent.sections).not.toContain('budgetChart');
    expect(sent.sections).not.toContain('budget');
    expect(calls.filter((c) => c.method === 'documents.exportDashboard')).toHaveLength(1);
    expect(dashboardExportText(plan, seen[0]!).notes.join(' ')).not.toMatch(/graphique/i);
  });

  it('m6 — second clic après une perte de droit : relecture à chaque clic, sans cache entre deux clics', async () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    const args = { format: 'pdf', targetPath: '/x.pdf', overwrite: false } as const;
    const sentSections = () => calls.filter((c) => c.method === 'documents.exportDashboard').map((c) => (c.params as { sections: string[] }).sections);
    state.allowed = new Set(['finance.budget', 'phases.overview', 'risks.register']);
    await sendDashboardExport(plan, { id: 'p' }, args);
    state.allowed = new Set(['phases.overview', 'risks.register']); // droit perdu entre deux clics
    const seen: (readonly DashboardExportSection[])[] = [];
    await sendDashboardExport(plan, { id: 'p' }, args, (s) => seen.push(s));
    const [first, second] = sentSections();
    expect(first).toContain('budgetChart');
    expect(second).not.toContain('budgetChart');
    expect(second).not.toContain('budget');
    expect(seen[0]).toEqual(second);
  });

  it('la note affichée après l’envoi suit les sections envoyées (`sent`), pas la lecture anticipée', () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    const notes = (sent: readonly DashboardExportSection[] | null, ahead: readonly DashboardExportSection[] | undefined) => dashboardExportText(plan, shownSections(sent, ahead)).notes;
    expect(shownSections(null, undefined)).toEqual([]);
    expect(shownSections(null, ['budget'])).toEqual(['budget']);
    expect(shownSections([], ['budgetChart'])).toEqual([]);
    expect(notes([], ['budget', 'budgetChart'])).not.toContain(NOTE); // droit perdu : envoi sans graphique
    expect(notes(['budget', 'budgetChart'], [])).toContain(NOTE);
    expect(notes(null, ['budgetChart'])).toContain(NOTE);
  });

  it('m6 — le bouton ne garde plus de mémo des droits : relecture au clic (`sendDashboardExport`)', () => {
    const src = fs.readFileSync('src/renderer/components/print/DashboardExportButton.tsx', 'utf8');
    expect(src).not.toMatch(/useMemo/);
    expect(src).not.toMatch(/sections: await pending/);
    expect(src).toContain('sendDashboardExport(plan, project');
    expect(src).toContain('shownSections(sent, ahead.data)');
  });
});
