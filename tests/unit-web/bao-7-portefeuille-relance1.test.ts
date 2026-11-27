/**
 * BAO-7, relance 1 des étapes 2 b et 3 (D-274) — R1 et R2.
 *
 * R1 : la météo du portefeuille (`PortfolioWeather.tsx`) se relit aussi sur les avis `access_*` et `workspace` (même règle que
 * `features/reports/data.ts`) : après un retrait de droit, la météo d'un projet que le compte ne lit plus disparaît (« — »), même
 * si les rangées affichées restent les mêmes (règle des fuites, D-267). Sans jsdom : le crochet `useQuery` est remplacé par un
 * double qui garde la lecture et son filtre d'avis ; l'essai rejoue ce que fait le vrai crochet (relire quand le filtre accepte).
 *
 * R2 (CH-12) : la pastille `WeatherTag` vit dans `src/renderer/components/weather-tag.tsx` ; la cellule du portefeuille l'emploie
 * (rendu identique, octet pour octet) au lieu d'un balisage recopié ; `features/reports/Weather.tsx` la réexporte seulement.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import type { ProjectWeather, WeatherLevel } from '../../src/core/contracts/api/reports';
import portfolioWeatherSource from '../../src/renderer/features/portfolio/PortfolioWeather.tsx?raw';
import reportsWeatherSource from '../../src/renderer/features/reports/Weather.tsx?raw';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const served: { value: ProjectWeather[] } = { value: [] };
const calls: unknown[] = [];
vi.mock('../../src/renderer/components/permissions', () => ({
  callIfAllowed: async (_method: string, params: unknown) => (calls.push(params), served.value),
  permissionFor: async () => 'yes',
}));
/** Double de `useQuery` : garde la dernière lecture et son filtre d'avis ; rend la dernière donnée lue. */
const query: { fetcher?: () => Promise<unknown>; refreshOn?: (n: ChangeNotice[]) => boolean; data: unknown } = { data: undefined };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => Promise<unknown>, _deps: unknown[], refreshOn: (n: ChangeNotice[]) => boolean) => {
    query.fetcher = fetcher;
    query.refreshOn = refreshOn;
    return { data: query.data, error: null, loading: false, reload: () => undefined };
  },
}));

const { PortfolioWeatherCell, usePortfolioWeather, PORTFOLIO_WEATHER_NONE } = await import('../../src/renderer/features/portfolio/PortfolioWeather');
const { WeatherTag } = await import('../../src/renderer/components/weather-tag');
const reportsWeather = await import('../../src/renderer/features/reports/Weather');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');

const IDS = ['p-a', 'p-b'];
/** Monte le crochet (rendu statique) puis rend les cellules des deux projets avec la donnée courante. */
const renderCells = () => {
  function Rows() {
    const data = usePortfolioWeather(IDS);
    return createElement('tr', null, ...IDS.map((id) => createElement(PortfolioWeatherCell, { key: id, projectId: id, projectName: id, data: data as never })));
  }
  return renderToStaticMarkup(createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement('table', null, createElement('tbody', null, createElement(Rows)))));
};
/** Ce que fait le vrai `useQuery` à la réception d'avis : relire si le filtre les accepte. */
const notify = async (notices: ChangeNotice[]) => {
  if (query.refreshOn?.(notices)) query.data = await query.fetcher?.();
};
const notice = (entityKind: string, projectId: string | null = null): ChangeNotice => ({ entityKind, entityId: 'x', projectId, action: 'update' });
const cell = (html: string, id: string) => {
  const cells = html.split('<td').slice(1);
  return cells[IDS.indexOf(id)] ?? '';
};

beforeEach(async () => {
  calls.length = 0;
  query.data = undefined;
  served.value = [
    { projectId: 'p-a', reportId: 'r-a', reportDate: '2026-11-19', weather: 'watch' },
    { projectId: 'p-b', reportId: 'r-b', reportDate: '2026-11-20', weather: 'good' },
  ] as ProjectWeather[];
  renderCells();
  query.data = await query.fetcher?.();
});

describe('BAO-7 relance 1, R1 — la météo se relit après un changement de droits', () => {
  for (const kind of ['access_assignment', 'access_role', 'workspace']) {
    it(`un avis « ${kind} » qui laisse les mêmes rangées relance la lecture`, async () => {
      expect(query.refreshOn?.([notice(kind)])).toBe(true);
      const before = calls.length;
      await notify([notice(kind)]);
      expect(calls.length).toBe(before + 1);
      expect(calls.at(-1)).toEqual({ projectIds: IDS });
    });
  }

  it('après un retrait de droit, la météo que le serveur ne rend plus disparaît (« — »), l’autre reste', async () => {
    let html = renderCells();
    expect(cell(html, 'p-a')).toContain('data-weather="watch"');
    // Le serveur ne rend plus le projet A (droit retiré) ; mêmes rangées affichées, aucun avis de point ni de projet.
    served.value = served.value.filter((w) => w.projectId !== 'p-a');
    await notify([notice('access_assignment')]);
    html = renderCells();
    expect(cell(html, 'p-a')).not.toContain('data-weather');
    expect(cell(html, 'p-a')).toContain(PORTFOLIO_WEATHER_NONE);
    expect(cell(html, 'p-b')).toContain('data-weather="good"');
  });

  it('les avis d’un autre genre ne relancent pas la lecture ; ceux d’un point ou d’un projet, oui (inchangé)', () => {
    expect(query.refreshOn?.([notice('item', 'p-a')])).toBe(false);
    expect(query.refreshOn?.([notice('report', 'p-a')])).toBe(true);
    expect(query.refreshOn?.([notice('project', 'p-a')])).toBe(true);
  });
});

describe('BAO-7 relance 1, R2 — une seule pastille de météo (CH-12)', () => {
  const levels: WeatherLevel[] = ['good', 'watch', 'bad'];

  it('la cellule du portefeuille rend exactement la pastille `WeatherTag`', async () => {
    for (const level of levels) {
      served.value = [{ projectId: 'p-a', reportId: 'r-a', reportDate: '2026-11-19', weather: level }] as ProjectWeather[];
      renderCells();
      query.data = await query.fetcher?.();
      const tag = renderToStaticMarkup(createElement(WeatherTag, { level }));
      expect(cell(renderCells(), 'p-a'), level).toContain(tag);
    }
  });

  it('`features/reports/Weather.tsx` réexporte la pastille commune, sans la redéfinir', () => {
    expect(reportsWeather.WeatherTag).toBe(WeatherTag);
    const code = reportsWeatherSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toMatch(/export \{ WeatherTag \} from '\.\.\/\.\.\/components\/weather-tag'/);
    expect(code).not.toContain('weather-tag weather-');
  });

  it('`PortfolioWeather.tsx` emploie `WeatherTag`, sans balisage de pastille recopié', () => {
    const code = portfolioWeatherSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toMatch(/import \{ WeatherTag \} from '\.\.\/\.\.\/components\/weather-tag'/);
    expect(code).toContain('<WeatherTag level={w.weather} />');
    for (const copied of ['weather-tag weather-', 'weather-symbol', 'weather-label', 'data-weather=', 'WEATHER_DISPLAY']) expect(code, copied).not.toContain(copied);
  });
});
