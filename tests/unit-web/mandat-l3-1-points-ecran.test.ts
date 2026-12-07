/**
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288) — onglet « Points d'avancement », rendu statique (`react-dom/server`, sans DOM), sur le
 * harnais de `bao-7-meteo-ecrans.test.ts` : lectures (`useQuery`) et droits (`useReportRights`) remplacés par des valeurs données.
 * Relecture du 2026-12-07, R3 : le badge et la phrase « Historique incomplet » (L3.8-h) n'étaient prouvés que côté serveur.
 * - un point sans valeurs figées (`historyIncomplete: true`) porte le badge et la phrase, et seulement lui ;
 * - L3.8-a : « Préparer le rapport » est offert sur chaque point, avec la date du point dans son nom accessible.
 * Le parcours réel (préparer le rapport d'un point choisi, point supprimé ensuite) est prouvé par `tests/e2e/mandat-l3-1-copil.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const state: { data: unknown; rights: unknown } = { data: undefined, rights: null };
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: state.data, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/reports/data', () => ({ useReportRights: () => state.rights, concernsReports: () => () => false }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ReportsTab } = await import('../../src/renderer/features/reports/ReportsTab');

const ctx = { project: { id: 'p', status: 'active' }, showTab: () => undefined } as never;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const tab = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(ReportsTab, { ctx })));
const summary = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  projectId: 'p',
  reportDate: '2026-11-19',
  weather: 'watch',
  weatherNote: 'Comité jeudi',
  createdAt: '2026-11-19T10:00:00.000Z',
  createdBy: 'Camille',
  updatedAt: '2026-11-19T10:00:00.000Z',
  updatedBy: 'Camille',
  rev: 1,
  ...over,
});
/** Morceau du rendu propre à un point (de son `<li>` au suivant). */
const entryOf = (html: string, date: string) => {
  const start = html.indexOf(`data-report-date="${date}"`);
  const next = html.indexOf('data-report-date="', start + 1);
  return html.slice(start, next < 0 ? undefined : next);
};

beforeEach(() => {
  state.data = undefined;
  state.rights = { create: true, update: true, remove: true };
});

describe('mandat-l3-1 — « Historique incomplet » dans la liste des points (R3, L3.8-h)', () => {
  it('point sans valeurs figées : badge et phrase ; point complet : ni l’un ni l’autre', () => {
    state.data = [summary(), summary({ id: 'r0', reportDate: '2026-11-01', weather: 'good', weatherNote: '', historyIncomplete: true })];
    const html = tab();
    const old = entryOf(html, '2026-11-01');
    const recent = entryOf(html, '2026-11-19');
    expect(plain(old)).toContain('Historique incomplet');
    expect(old).toContain('data-report="historique-incomplet"');
    expect(plain(old)).toContain('ses rapports laissent ces parties à compléter, sans reprendre celles d’aujourd’hui');
    expect(plain(recent)).not.toContain('Historique incomplet');
    expect(recent).not.toContain('historique-incomplet');
    expect((html.match(/data-report="historique-incomplet"/g) ?? []).length).toBe(1);
  });

  it('aucun point incomplet : aucune mention', () => {
    state.data = [summary(), summary({ id: 'r0', reportDate: '2026-11-01' })];
    expect(plain(tab())).not.toContain('Historique incomplet');
  });
});

describe('mandat-l3-1 — « Préparer le rapport » sur chaque point (L3.8-a)', () => {
  it('deux points : deux boutons, chacun nommé par la date de son point, même sans droit d’écrire', () => {
    state.data = [summary(), summary({ id: 'r0', reportDate: '2026-11-01', weather: 'good', weatherNote: '' })];
    state.rights = { create: false, update: false, remove: false };
    const html = tab();
    expect((html.match(/>Préparer le rapport</g) ?? []).length).toBe(2);
    expect(entryOf(html, '2026-11-19')).toContain('aria-label="Préparer le rapport du point du 19/11/2026"');
    expect(entryOf(html, '2026-11-01')).toContain('aria-label="Préparer le rapport du point du 01/11/2026"');
  });
});
