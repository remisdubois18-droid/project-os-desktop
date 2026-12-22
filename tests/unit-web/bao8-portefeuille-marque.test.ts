/**
 * BAO-8, seconde moitié du portefeuille (D-271, réponse 21 ; UC-21) — marque visible du dépassement du payé au-delà du commandé
 * dans la cellule du budget (CH-169) : les deux sortes portent une marque, mots de l'export du budget (`paidOverrunAlertLabel`) —
 * « Dépassement à expliquer » (`paid_overrun`), « Dépassement du commandé » (`paid_overrun_optional`) ; aucune marque sans sorte
 * (dépassement vu ou expliqué, lecteur partiel, ancienne réponse sans le champ). La marque et le libellé lu suivent
 * `paidOverrunKind`, jamais le texte ni le nombre des alertes. Le filtre « Dépassement de budget » ne change pas.
 * Rendu statique par `react-dom/server`, comme `ux-portefeuille-priorites.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Indicator, PortfolioBudget, PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { paidOverrunAlertLabel } from '../../src/core/finance/budget-export';
import { formatMoney } from '../../src/core/finance/format';
import { IndicatorsPanel, filterProjects } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });

const budget = (over: Partial<PortfolioBudget> = {}): PortfolioBudget => ({ currency: '€', planned: 10000, committed: 6000, actual: 6500, overrun: false, alerts: [], ...over });

const row = (name: string, b: PortfolioBudget): PortfolioProjectRow => ({
  projectId: `p-${name}`,
  code: null,
  name,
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

const overview = (rows: PortfolioProjectRow[]): PortfolioOverview => ({
  today: '2026-11-26',
  includeClosed: false,
  rows,
  totals: [],
  excluded: { count: 0, statuses: [] },
  rules: [],
});

/** Cellule du budget du tableau détaillé (lien `data-portfolio-link="budget"`, jusqu'à `</td>`). */
const budgetCell = (b: PortfolioBudget): string => {
  const html = renderToStaticMarkup(
    createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: overview([row('Alpha', b)]) })),
  );
  const i = html.indexOf('data-portfolio-link="budget"');
  expect(i).toBeGreaterThan(-1);
  const start = html.lastIndexOf('<td', i);
  return html.slice(start, html.indexOf('</td>', i));
};

/** « payé 6 500 € » tel que l'écran l'écrit (espaces de `formatAmount`). */
const PAID = `payé ${formatMoney(6500)} €`;
const WARNING = (label: string) => `<span class="portfolio-flag portfolio-flag-warning">${label}</span>`;
const DANGER = '<span class="portfolio-flag portfolio-flag-danger">Dépassement</span>';
const M_REQUIRED = 'PRJ-B-1 « Licences » : payé 6 500,00 € au-delà du commandé 6 000,00 € — dépassement à expliquer (500,00 €)';
const M_OPTIONAL = 'PRJ-B-1 « Licences » : payé 6 500,00 € au-delà du commandé 6 000,00 € — dépassement de 500,00 €';

describe('portefeuille — marque du dépassement du payé au-delà du commandé (CH-169)', () => {
  it('cause obligatoire : marque « Dépassement à expliquer », dite dans le libellé lu', () => {
    const cell = budgetCell(budget({ alerts: [M_REQUIRED], paidOverrunKind: 'paid_overrun' }));
    expect(cell).toContain(WARNING('Dépassement à expliquer'));
    expect(cell).not.toContain('Dépassement du commandé');
    expect(cell).not.toContain(DANGER);
    expect(cell).toContain(`${PAID}, dépassement à expliquer — ouvrir le budget du projet Alpha`);
  });

  it('cause facultative : marque « Dépassement du commandé », dite dans le libellé lu', () => {
    const cell = budgetCell(budget({ alerts: [M_OPTIONAL], paidOverrunKind: 'paid_overrun_optional' }));
    expect(cell).toContain(WARNING('Dépassement du commandé'));
    expect(cell).not.toContain('Dépassement à expliquer');
    expect(cell).toContain(`${PAID}, dépassement du commandé — ouvrir le budget du projet Alpha`);
  });

  it('mots de l’export du budget (paidOverrunAlertLabel), une seule table de mots', () => {
    expect(paidOverrunAlertLabel('paid_overrun')).toBe('Dépassement à expliquer');
    expect(paidOverrunAlertLabel('paid_overrun_optional')).toBe('Dépassement du commandé');
  });

  it('aucune sorte (null ou champ absent) : aucune marque, même si le texte des alertes porte les mots des deux sortes', () => {
    for (const b of [budget({ alerts: [M_REQUIRED, M_OPTIONAL], paidOverrunKind: null }), budget({ alerts: [M_REQUIRED, M_OPTIONAL] })]) {
      const cell = budgetCell(b);
      expect(cell).not.toContain('portfolio-flag');
      expect(cell).toContain(`${PAID} — ouvrir le budget du projet Alpha`);
      // L'info-bulle garde le texte des alertes : seule la marque dépend de la sorte.
      expect(cell).toContain('dépassement à expliquer (500,00 €)');
    }
  });

  it('sorte sans aucune alerte : la marque suit la sorte, pas le nombre d’alertes', () => {
    expect(budgetCell(budget({ alerts: [], paidOverrunKind: 'paid_overrun' }))).toContain(WARNING('Dépassement à expliquer'));
    expect(budgetCell(budget({ alerts: ['Seuil d’alerte atteint.', 'Autre alerte.'] }))).not.toContain('portfolio-flag');
  });

  it('dépassement du prévu et dépassement du payé : les deux marques, « Dépassement » d’abord', () => {
    const cell = budgetCell(budget({ overrun: true, alerts: ['Dépassement : …', M_OPTIONAL], paidOverrunKind: 'paid_overrun_optional' }));
    expect(cell).toContain(`${DANGER}${WARNING('Dépassement du commandé')}`);
    expect(cell).toContain(`${PAID}, dépassement, dépassement du commandé — ouvrir le budget du projet Alpha`);
  });

  it('le filtre « Dépassement de budget » ne lit que overrun : une sorte seule ne le déclenche pas', () => {
    const rows = [row('Alpha', budget({ paidOverrunKind: 'paid_overrun' })), row('Beta', budget({ overrun: true }))];
    expect(filterProjects(rows, '', new Set(['budgetOverrun'])).map((r) => r.name)).toEqual(['Beta']);
  });
});
