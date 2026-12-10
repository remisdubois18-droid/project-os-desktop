/**
 * Mandat D-288, tranche suites-libelles, point 5 (suite de l3-5c ; D-291 Q26) — portefeuille : quand les éditions diffusées des points
 * d'un projet retenu ne sont pas lues (le compte ne lit pas les points : rien n'est retiré par le service), une phrase le dit sous les
 * synthèses, au lieu d'un « Avancement global » muet. Droits lus sans trace ; hors équipe, aucune phrase.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const state = vi.hoisted(() => ({ unread: undefined as string[] | undefined }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => (String(fetcher).includes('unreadReportProjects') ? { data: state.unread, error: null, loading: false } : { data: undefined, error: null, loading: true }),
}));

const { editionsUnreadText, IndicatorsPanel, unreadReportProjects } = await import('../../src/renderer/features/portfolio/IndicatorsPanel');

const row = (name: string): PortfolioProjectRow =>
  ({
    projectId: `p-${name}`, code: null, name, status: 'active', methodKey: 'builtin.simple', methodName: 'Méthode simple', methodVersion: '1.3.0',
    phase: { applicable: false, reason: 'Sans étape' }, nextMilestone: { applicable: false, reason: 'Sans jalon' },
    progress: { applicable: true, value: { done: 2, counted: 4, ratio: 0.5, byType: [] } },
    overdue: { applicable: true, value: [] }, blocked: { applicable: true, value: [] }, pendingDecisions: { applicable: true, value: [] },
    risks: { applicable: false, reason: '—' }, budget: { applicable: false, reason: '—' }, dependencyConflicts: 0, lastActivity: null,
    tabs: { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' },
  }) as PortfolioProjectRow;
const data = (rows: PortfolioProjectRow[]): PortfolioOverview => ({
  today: '2026-12-10', includeClosed: false, rows, excluded: { count: 0, statuses: [] }, rules: [],
  totals: [{ key: 'progress', label: 'Avancement global', value: '50 %', rule: 'Règle.', projectIds: rows.map((r) => r.projectId) }],
});
const render = (d: PortfolioOverview) =>
  renderToStaticMarkup(createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: d })));

describe('suites-libelles, point 5 — phrase du portefeuille quand les éditions des points ne sont pas lues', () => {
  it('projets retenus sans lecture certaine des points (`no`) ; une lecture des droits en panne compte comme non lue', async () => {
    const decide = async (method: string, projectId: string) => {
      expect(method).toBe('report.list');
      if (projectId === 'p-D') throw new Error('panne');
      return ({ 'p-A': 'yes', 'p-B': 'no', 'p-C': 'partial' } as const)[projectId as 'p-A'];
    };
    expect(await unreadReportProjects([row('A'), row('B'), row('C'), row('D')], decide)).toEqual(['p-B', 'p-D']);
  });

  it('textes : aucun projet → rien ; un projet ; deux projets ; jamais « (s) »', () => {
    expect(editionsUnreadText([])).toBeNull();
    expect(editionsUnreadText(['Messagerie fictive'])).toBe('Les éditions diffusées des points ne sont pas lues pour Messagerie fictive : si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement de ce projet.');
    expect(editionsUnreadText(['Alpha', 'Beta'])).toContain('pour Alpha, Beta : ');
    expect(editionsUnreadText(['Alpha', 'Beta'])).toContain('de ces projets.');
    expect(editionsUnreadText(['Alpha', 'Beta'])).not.toContain('(s)');
    expect(editionsUnreadText(['A', 'B', 'C', 'D', 'E', 'F', 'G'])).toContain('pour A, B, C, D, E et 2 autres projets : ');
  });

  it('écran : la phrase nomme le projet sous les synthèses ; aucune phrase quand tout est lu ou pendant la lecture des droits', () => {
    state.unread = ['p-Beta'];
    const html = render(data([row('Alpha'), row('Beta')]));
    expect(html).toContain('data-portfolio="editions-non-lues"');
    expect(html).toContain('ne sont pas lues pour Beta : ');
    expect(html.indexOf('data-portfolio="editions-non-lues"')).toBeGreaterThan(html.indexOf('data-total="progress"'));
    state.unread = [];
    expect(render(data([row('Alpha')]))).not.toContain('editions-non-lues');
    state.unread = undefined;
    expect(render(data([row('Alpha')]))).not.toContain('editions-non-lues');
  });
});
