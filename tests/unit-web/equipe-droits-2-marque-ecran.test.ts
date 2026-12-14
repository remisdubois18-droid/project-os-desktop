/**
 * EQUIPE-DROITS, étape 2, point 6 (n° 24 ; Q-2-3) — cellule du budget du portefeuille pour un lecteur partiel (`partialRead`) :
 * la marque du dépassement du payé (sorte calculée sur ses seules lignes) et la ligne « Lignes que vous lisez » sous les montants ;
 * le libellé lu dit « (lignes que vous lisez) ». Sans `partialRead` : cellule identique à celle d'avant l'étape
 * (`bao8-portefeuille-marque`, inchangé). Rendu statique par `react-dom/server`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Indicator, PortfolioBudget, PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { formatAmount } from '../../src/core/finance/format';
import { IndicatorsPanel } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
const budget = (over: Partial<PortfolioBudget> = {}): PortfolioBudget => ({ currency: '€', planned: 700, committed: 100, actual: 150, overrun: false, alerts: [], ...over });
const row = (b: PortfolioBudget): PortfolioProjectRow => ({
  projectId: 'p-alpha',
  code: null,
  name: 'Alpha',
  status: 'active',
  methodKey: 'builtin.simple',
  methodName: 'Méthode simple',
  methodVersion: '1.3.0',
  program: null,
  direction: null,
  phase: ok({ key: 'montage', label: 'Montage', position: 1, count: 3 }),
  nextMilestone: ok({ label: 'Fin de l’étape « Montage »', date: '2026-12-01', late: false, item: null, source: 'phase' }),
  progress: ok({ done: 4, counted: 10, ratio: 0.4, byType: [{ typeKey: 'action', label: 'Actions', done: 4, counted: 10 }] }),
  overdue: ok([]),
  blocked: ok([]),
  pendingDecisions: ok([]),
  risks: ok({ open: 0, highest: null, unrated: 0, items: [] }),
  budget: ok(b),
  dependencyConflicts: 0,
  lastActivity: null,
  tabs: { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' },
});
const overview = (rows: PortfolioProjectRow[]): PortfolioOverview => ({ today: '2026-12-01', includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: [] });
const budgetCell = (b: PortfolioBudget): string => {
  const html = renderToStaticMarkup(
    createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: overview([row(b)]) })),
  );
  const i = html.indexOf('data-portfolio-link="budget"');
  expect(i).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<td', i), html.indexOf('</td>', i));
};
const PAID = `payé ${formatAmount(150)} €`;
const WARNING = (label: string) => `<span class="portfolio-flag portfolio-flag-warning">${label}</span>`;
const MENTION = '<span class="muted small">Lignes que vous lisez</span>';

describe('portefeuille — cellule du budget d’un lecteur partiel (étape 2, point 6)', () => {
  it('partialRead et une sorte : la marque, « Lignes que vous lisez » sous les montants, « (lignes que vous lisez) » dans le libellé lu', () => {
    const cell = budgetCell(budget({ paidOverrunKind: 'paid_overrun_optional', partialRead: true }));
    expect(cell).toContain(WARNING('Dépassement du commandé'));
    expect(cell).toContain(MENTION);
    expect(cell.indexOf(MENTION)).toBeGreaterThan(cell.indexOf('Payé'));
    expect(cell.indexOf(MENTION)).toBeLessThan(cell.indexOf('portfolio-flag-warning'));
    expect(cell).toContain(`${PAID} (lignes que vous lisez), dépassement du commandé — ouvrir le budget du projet Alpha`);
  });

  it('partialRead sans sorte : la mention seule, aucune marque', () => {
    const cell = budgetCell(budget({ paidOverrunKind: null, partialRead: true }));
    expect(cell).toContain(MENTION);
    expect(cell).not.toContain('portfolio-flag');
    expect(cell).toContain(`${PAID} (lignes que vous lisez) — ouvrir le budget du projet Alpha`);
  });

  it('sans partialRead : ni mention, ni « lignes que vous lisez » — cellule d’avant l’étape', () => {
    for (const b of [budget({ paidOverrunKind: 'paid_overrun_optional' }), budget({ paidOverrunKind: null }), budget()]) {
      const cell = budgetCell(b);
      expect(cell).not.toMatch(/[Ll]ignes que vous lisez/);
    }
    expect(budgetCell(budget({ paidOverrunKind: 'paid_overrun_optional' }))).toContain(`${PAID}, dépassement du commandé — ouvrir le budget du projet Alpha`);
  });
});
