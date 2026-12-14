/**
 * Mandat D-288, tranche suites-libelles, point 5 et relance 1 (R5 ; suite de l3-5c, D-291 Q26) — portefeuille : les phrases du service
 * sur les éditions diffusées non lues (`rules`, préfixe `EDITIONS_NOTE_PREFIX`) sont montrées sous les synthèses, hors du repli « Règles
 * de calcul » ; les autres règles restent dans le repli. Aucune règle de droit à l'écran.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { EDITIONS_NOTE_PREFIX, editionNotesOf, IndicatorsPanel } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const row = (name: string): PortfolioProjectRow =>
  ({
    projectId: `p-${name}`, code: null, name, status: 'active', methodKey: 'builtin.simple', methodName: 'Méthode simple', methodVersion: '1.3.0', program: null, direction: null,
    phase: { applicable: false, reason: 'Sans étape' }, nextMilestone: { applicable: false, reason: 'Sans jalon' },
    progress: { applicable: true, value: { done: 2, counted: 4, ratio: 0.5, byType: [] } },
    overdue: { applicable: true, value: [] }, blocked: { applicable: true, value: [] }, pendingDecisions: { applicable: true, value: [] },
    risks: { applicable: false, reason: '—' }, budget: { applicable: false, reason: '—' }, dependencyConflicts: 0, lastActivity: null,
    tabs: { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' },
  }) as PortfolioProjectRow;
const NOTE = 'Les éditions diffusées des points ne sont pas lues pour Beta : si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement de ce projet.';
const data = (rules: string[]): PortfolioOverview => ({
  today: '2026-12-10', includeClosed: false, rows: [row('Alpha'), row('Beta')], excluded: { count: 0, statuses: [] }, rules,
  totals: [{ key: 'progress', label: 'Avancement global', value: '50 %', rule: 'Règle.', projectIds: ['p-Alpha', 'p-Beta'] }],
});
const render = (d: PortfolioOverview) =>
  renderToStaticMarkup(createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: d })));

describe('suites-libelles, point 5 (R5) — phrase du portefeuille quand les éditions des points ne sont pas lues', () => {
  it('séparation : phrases des éditions d’un côté, autres règles de l’autre', () => {
    expect(EDITIONS_NOTE_PREFIX).toBe('Les éditions diffusées des points ');
    expect(editionNotesOf(['Règle A.', NOTE])).toEqual({ notes: [NOTE], others: ['Règle A.'] });
  });

  it('écran : la phrase du service sous les synthèses, une seule fois, hors du repli ; aucune phrase sans note du service', () => {
    const html = render(data(['Indicateurs recalculés à partir de chaque projet.', NOTE]));
    expect(html).toContain('data-portfolio="editions-non-lues"');
    expect(html.split('ne sont pas lues pour Beta').length - 1).toBe(1);
    expect(html.indexOf('data-portfolio="editions-non-lues"')).toBeGreaterThan(html.indexOf('data-total="progress"'));
    expect(html.indexOf('ne sont pas lues pour Beta')).toBeLessThan(html.indexOf('portfolio-rules'));
    expect(html).toContain('Indicateurs recalculés à partir de chaque projet.');
    expect(render(data(['Indicateurs recalculés à partir de chaque projet.']))).not.toContain('editions-non-lues');
  });
});
