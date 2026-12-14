/**
 * BAO-7, étape 3, résultat 12 (UC-21) — colonne « Météo » de « Détails par projet » (`IndicatorsPanel.tsx`, passage CH-259 ;
 * cellule et lecture dans `src/renderer/features/portfolio/PortfolioWeather.tsx`). La météo d'un projet est celle de son dernier
 * point, **posée par une personne** : un projet sans point, ou que le compte ne lit pas, montre « — », jamais un niveau inventé.
 * Lecture : `callIfAllowed('report.latestByProject', { projectIds })` sur les projets affichés, coupés à `REPORT_PROJECTS_MAX`
 * (au-delà : « — » et une phrase) ; sans droit, aucun appel (aucun refus inscrit). Rendu statique par `react-dom/server`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Indicator, PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { REPORT_PROJECTS_MAX, type ProjectWeather } from '../../src/core/contracts/api/reports';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const perm: { value: 'yes' | 'no' | 'partial' } = { value: 'yes' };
const log: { method: string; params: unknown; via: 'callIfAllowed' | 'call' }[] = [];
const served: { value: ProjectWeather[] } = { value: [] };
vi.mock('../../src/renderer/components/permissions', () => ({
  callIfAllowed: async (method: string, params: unknown) => (log.push({ method, params, via: 'callIfAllowed' }), perm.value === 'yes' ? served.value : null),
  permissionFor: async () => perm.value,
}));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/client')>();
  return { ...real, call: async (method: string, params: unknown) => (log.push({ method, params, via: 'call' }), served.value) };
});
/** Données de la lecture rendues par le crochet (rendu statique : aucun effet n'est exécuté). */
const state: { data: unknown } = { data: undefined };
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: state.data, error: null, loading: false, reload: () => undefined }) }));

const { loadPortfolioWeather, PORTFOLIO_WEATHER_TOO_MANY } = await import('../../src/renderer/features/portfolio/PortfolioWeather');
const { IndicatorsPanel } = await import('../../src/renderer/features/portfolio/IndicatorsPanel');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
const row = (name: string): PortfolioProjectRow => ({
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
  nextMilestone: ok(null),
  progress: ok({ done: 4, counted: 10, ratio: 0.4, byType: [] }),
  overdue: ok([]),
  blocked: ok([]),
  pendingDecisions: ok([]),
  risks: ok({ open: 0, highest: null, unrated: 0, items: [] }),
  budget: ok({ currency: '€', planned: null, committed: null, actual: null, overrun: false, alerts: [] }),
  dependencyConflicts: 0,
  lastActivity: null,
  tabs: { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' },
});
const overview = (rows: PortfolioProjectRow[]): PortfolioOverview => ({ today: '2026-11-27', includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: [] });
const render = (rows: PortfolioProjectRow[]) =>
  renderToStaticMarkup(
    createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: overview(rows) })),
  );
/** Tableau « Détails par projet » seul. */
const details = (html: string) => html.slice(html.indexOf('data-portfolio="projets"'), html.indexOf('</table>', html.indexOf('data-portfolio="projets"')));
/** Cellule « Météo » de la rangée d'un projet (deuxième cellule de la rangée, juste après « Projet »). */
const weatherCell = (html: string, name: string) => {
  const t = details(html);
  const start = t.indexOf(`data-project="${name}"`);
  const td = t.indexOf('<td', start);
  return t.slice(td, t.indexOf('</td>', td));
};
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();

beforeEach(() => {
  perm.value = 'yes';
  log.length = 0;
  served.value = [];
  state.data = undefined;
});

describe('BAO-7 — météo au portefeuille : lecture', () => {
  it('avec droit : un seul appel, par `callIfAllowed`, sur les projets affichés', async () => {
    served.value = [{ projectId: 'p-A', reportId: 'r', reportDate: '2026-11-19', weather: 'watch' }];
    const got = await loadPortfolioWeather(['p-A', 'p-B']);
    expect(log).toEqual([{ method: 'report.latestByProject', params: { projectIds: ['p-A', 'p-B'] }, via: 'callIfAllowed' }]);
    expect(got).toEqual({ asked: ['p-A', 'p-B'], weather: served.value });
  });
  it('sans droit : aucun appel direct (aucun refus inscrit), météo non lue', async () => {
    perm.value = 'no';
    const got = await loadPortfolioWeather(['p-A']);
    expect(log.filter((l) => l.via === 'call')).toEqual([]);
    expect(got).toEqual({ asked: ['p-A'], weather: null });
  });
  it(`plus de ${REPORT_PROJECTS_MAX} projets affichés : liste coupée à ${REPORT_PROJECTS_MAX}`, async () => {
    const ids = Array.from({ length: REPORT_PROJECTS_MAX + 5 }, (_, i) => `p-${i}`);
    const got = await loadPortfolioWeather(ids);
    expect((log[0]!.params as { projectIds: string[] }).projectIds).toEqual(ids.slice(0, REPORT_PROJECTS_MAX));
    expect(got.asked).toHaveLength(REPORT_PROJECTS_MAX);
  });
  it('aucun projet affiché : aucun appel', async () => {
    expect(await loadPortfolioWeather([])).toEqual({ asked: [], weather: [] });
    expect(log).toEqual([]);
  });
});

describe('BAO-7 — météo au portefeuille : colonne', () => {
  it('colonne « Météo » juste après « Projet » dans « Détails par projet » (pas dans la synthèse des priorités)', () => {
    state.data = { asked: ['p-A'], weather: [] };
    const html = render([row('A')]);
    const heads = [...details(html).matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
    expect(heads.slice(0, 3)).toEqual(['Projet', 'Météo', 'Méthode']);
    const synth = html.slice(html.indexOf('data-portfolio="priorites"'), html.indexOf('</table>', html.indexOf('data-portfolio="priorites"')));
    expect(synth).not.toContain('Météo');
  });
  it('projet avec un point : symbole et mot du noyau, date du point, lien vers les points d’avancement du projet source', () => {
    state.data = { asked: ['p-A'], weather: [{ projectId: 'p-A', reportId: 'r', reportDate: '2026-11-19', weather: 'watch' }] };
    const cell = weatherCell(render([row('A')]), 'A');
    expect(plain(cell)).toBe('⛅ À surveiller 19/11/2026');
    expect(cell).toContain('data-weather="watch"');
    expect(cell).toContain('data-portfolio-link="weather"');
    expect(cell).toContain('aria-label="Météo : ⛅ À surveiller, point du 19/11/2026 — ouvrir les points d’avancement du projet A"');
  });
  it('projet sans point : « — », jamais un niveau inventé', () => {
    state.data = { asked: ['p-A', 'p-B'], weather: [{ projectId: 'p-A', reportId: 'r', reportDate: '2026-11-19', weather: 'good' }] };
    const cell = weatherCell(render([row('A'), row('B')]), 'B');
    expect(plain(cell)).toBe('—');
    expect(cell).not.toContain('data-weather');
    expect(cell).not.toContain('<button');
  });
  it('météo non lue (sans droit) ou pas encore chargée : « — » partout', () => {
    for (const data of [{ asked: ['p-A'], weather: null }, undefined]) {
      state.data = data;
      const cell = weatherCell(render([row('A')]), 'A');
      expect(plain(cell)).toBe('—');
      expect(cell).not.toContain('data-weather');
    }
  });
  it(`projet au-delà des ${REPORT_PROJECTS_MAX} premiers affichés : « — » et la phrase`, () => {
    state.data = { asked: ['p-A'], weather: [{ projectId: 'p-A', reportId: 'r', reportDate: '2026-11-19', weather: 'bad' }] };
    const html = render([row('A'), row('B')]);
    expect(plain(weatherCell(html, 'A'))).toBe('⛈ En difficulté 19/11/2026');
    expect(plain(weatherCell(html, 'B'))).toBe(plain(`— ${PORTFOLIO_WEATHER_TOO_MANY}`));
    expect(plain(PORTFOLIO_WEATHER_TOO_MANY)).toContain(plain(REPORT_PROJECTS_MAX.toLocaleString('fr-FR')));
  });
});
