/**
 * BAO-7, relance D-267, constat n1 (UC-15) — encart « Météo du projet » d'un compte qui ne lit pas la météo.
 * `report.latest` rend lui-même `null` quand le projet n'a aucun point : le cas « non lu » se décide **avant** l'appel,
 * d'après le droit (`permissionFor`), jamais d'après la valeur rendue. Et la phrase vient de la règle du noyau
 * (`weatherCardText`), jamais écrite en dur à l'écran.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const perm: { value: 'yes' | 'no' | 'partial' } = { value: 'yes' };
const calls: string[] = [];
const latest: { value: unknown } = { value: null };
vi.mock('../../src/renderer/components/permissions', () => ({
  permissionFor: async (method: string) => (calls.push(`permissionFor:${method}`), perm.value),
  callIfAllowed: async (method: string) => (calls.push(`call:${method}`), perm.value === 'yes' ? latest.value : null),
}));
const state: { data: unknown } = { data: undefined };
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: state.data, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/reports/data', () => ({ concernsReports: () => () => false }));
// Règle du noyau remplacée pour le cas « non lu » : l'encart doit montrer ce qu'elle rend, pas une phrase à lui.
const MARK = 'Phrase non lu rendue par le noyau (essai)';
vi.mock('../../src/core/reports/weather', async (orig) => {
  const real = await orig<typeof import('../../src/core/reports/weather')>();
  return { ...real, weatherCardText: (r: Parameters<typeof real.weatherCardText>[0]) => (r === 'unread' ? { kind: 'unread', lines: [MARK] } : real.weatherCardText(r)) };
});

const { loadWeatherCard, ReportsCockpitCard } = await import('../../src/renderer/features/reports/ReportsCockpitCard');

const ctx = { project: { id: 'p', status: 'active' }, showTab: () => undefined } as never;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

beforeEach(() => {
  perm.value = 'yes';
  calls.length = 0;
  latest.value = null;
  state.data = undefined;
});

describe('BAO-7 — lecture de l’encart : « non lu » décidé avant l’appel, d’après le droit', () => {
  it('sans droit : « non lu », sans appeler `report.latest`', async () => {
    perm.value = 'no';
    expect(await loadWeatherCard('p')).toEqual({ read: false });
    expect(calls).toEqual(['permissionFor:report.latest']);
  });
  it('droit partiel : « non lu » aussi (même limite que `callIfAllowed`)', async () => {
    perm.value = 'partial';
    expect(await loadWeatherCard('p')).toEqual({ read: false });
    expect(calls).not.toContain('call:report.latest');
  });
  it('avec droit et aucun point : lu, `latest` vaut `null` (« aucun point »), jamais « non lu »', async () => {
    expect(await loadWeatherCard('p')).toEqual({ read: true, latest: null });
    expect(calls).toEqual(['permissionFor:report.latest', 'call:report.latest']);
  });
  it('avec droit et un point : lu, le point rendu', async () => {
    latest.value = { report: { weather: 'good' } };
    expect(await loadWeatherCard('p')).toEqual({ read: true, latest: { report: { weather: 'good' } } });
  });
});

describe('BAO-7 — encart d’un compte qui ne lit pas la météo', () => {
  it('la phrase rendue par la règle du noyau, jamais une phrase écrite à l’écran ; aucun lien vers les points', () => {
    state.data = { read: false };
    const text = plain(renderToStaticMarkup(createElement(ReportsCockpitCard, { ctx })));
    expect(text).toContain(MARK);
    expect(text).not.toContain('Votre compte ne lit pas la météo de ce projet.');
    expect(text).not.toContain('Aucun point d’avancement.');
    expect(text).not.toContain('Points d’avancement');
  });
});
