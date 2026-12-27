/**
 * RCI-03 (audit du 21/12/2026, chantier Fiabilité des données) — une lecture en échec ne s'affiche plus comme un état vide : état
 * `status` de `useQuery`, bandeau « Impossible de lire … » avec « Réessayer » (`components/query-state.tsx`), et les endroits cités
 * par l'audit : encarts « Prochain jalon », « Propositions à valider », « Dernières modifications » du tableau de bord, et la clôture
 * du projet. Rendu statique (`react-dom/server`). Le parcours dans l'application assemblée est
 * `tests/e2e/fiabilite-rci03-lecture-en-echec.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  /** Méthodes dont la lecture échoue (reconnues dans le texte de la fonction de lecture). */
  failing: [] as string[],
  /** Méthodes encore en cours de lecture. */
  pending: [] as string[],
  reloads: 0,
}));

vi.mock('../../src/renderer/api/hooks', async (orig) => {
  const { ApiError } = await import('../../src/renderer/api/client');
  return {
    ...(await orig<object>()),
    useQuery: (fn: () => Promise<unknown>) => {
      const src = fn.toString();
      const reload = () => void Q.reloads++;
      if (Q.failing.some((m) => src.includes(m))) return { data: undefined, error: new ApiError('INTERNAL', 'Panne simulée.'), loading: false, status: 'error', reload };
      if (Q.pending.some((m) => src.includes(m))) return { data: undefined, error: null, loading: true, status: 'loading', reload };
      return { data: undefined, error: null, loading: false, status: 'ready', reload };
    },
  };
});
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => null, projectDashboard: () => null, hasOwnDashboard: () => false, save: async () => undefined, reset: async () => undefined }),
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: () => Promise.resolve(null) }));
vi.mock('../../src/renderer/features/registry', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/features/registry')>();
  return { ...real, cockpitCards: () => [], projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { ClosurePanel } = await import('../../src/renderer/features/projects/ClosurePanel');
const { QueryView, ReadFailed, READ_LOADING, READ_RETRY, readFailedTitle } = await import('../../src/renderer/components/query-state');
const { queryStatus } = await vi.importActual<typeof import('../../src/renderer/api/hooks')>('../../src/renderer/api/hooks');
const { ApiError } = await import('../../src/renderer/api/client');
const { phasesMethod } = await import('../../src/core/methods/builtin');

const project = { id: 'p', name: 'Projet', code: null, status: 'active', rev: 1, methodKey: phasesMethod.key, methodVersion: phasesMethod.version, fields: {} } as unknown as Project;
const ctx = {
  project,
  method: { key: phasesMethod.key, version: phasesMethod.version, name: phasesMethod.name, definition: phasesMethod },
  items: [],
  moduleData: {},
  openItem: () => undefined,
  showView: () => undefined,
  showTab: () => undefined,
  createItem: () => undefined,
} as never;

const cockpit = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
const card = (page: string, testId: string): string => {
  const at = page.indexOf(`data-cockpit="${testId}"`);
  expect(at, `encart ${testId}`).toBeGreaterThan(-1);
  return page.slice(at, page.indexOf('</section>', at));
};

beforeEach(() => {
  Q.failing = [];
  Q.pending = [];
  Q.reloads = 0;
});

describe('RCI-03 — état d’une lecture', () => {
  it('queryStatus : chargement tant que rien n’est lu, erreur dès qu’une lecture échoue (même avec une donnée plus ancienne), prête sinon', () => {
    const err = new ApiError('INTERNAL', 'x');
    expect(queryStatus({ data: undefined, error: null, loading: true })).toBe('loading');
    expect(queryStatus({ data: [1], error: null, loading: true })).toBe('ready');
    expect(queryStatus({ data: [1], error: err, loading: false })).toBe('error');
    expect(queryStatus({ data: undefined, error: err, loading: false })).toBe('error');
    expect(queryStatus({ data: null, error: null, loading: false })).toBe('ready');
  });

  it('QueryView : chargement, puis bandeau avec « Réessayer » en cas d’échec ; le contenu (et son état vide) seulement avec une donnée lue', () => {
    const view = (q: object) => renderToStaticMarkup(createElement(QueryView<string[]>, { q: q as never, what: 'les jalons', children: (d: string[]) => (d.length ? d.join(',') : 'Aucun jalon à venir.') }));
    expect(view({ data: undefined, error: null, loading: true, reload: () => undefined })).toContain(READ_LOADING);
    const failed = view({ data: undefined, error: new ApiError('INTERNAL', 'Panne simulée.'), loading: false, reload: () => undefined });
    expect(failed).toContain(readFailedTitle('les jalons'));
    expect(failed).toContain('Panne simulée.');
    expect(failed).toContain(`>${READ_RETRY}<`);
    expect(failed).toContain('role="alert"');
    expect(failed).not.toContain('Aucun jalon');
    expect(view({ data: [], error: null, loading: false, reload: () => undefined })).toContain('Aucun jalon à venir.');
    const stale = renderToStaticMarkup(createElement(ReadFailed, { what: 'les jalons', error: { message: 'Panne.' }, stale: true }));
    expect(stale).toContain('n’est peut-être plus à jour');
    expect(stale).not.toContain(READ_RETRY);
  });
});

describe('RCI-03 — tableau de bord', () => {
  it('lectures en échec : bandeau dans « Prochain jalon », « Propositions à valider » et « Dernières modifications », jamais l’état vide', () => {
    Q.failing = ['phases.overview', 'proposals.list', 'history.list'];
    const page = cockpit();
    const jalon = card(page, 'prochain-jalon');
    expect(jalon).toContain(readFailedTitle('les étapes du projet'));
    expect(jalon).toContain(READ_RETRY);
    expect(jalon).not.toContain('Aucun jalon à venir');
    const propositions = card(page, 'propositions');
    expect(propositions).toContain(readFailedTitle('les propositions du projet'));
    expect(propositions).not.toContain('Aucune proposition en attente');
    const activite = card(page, 'activite');
    expect(activite).toContain(readFailedTitle('l’historique du projet'));
    expect(activite).not.toContain('Aucune activité');
  });

  it('lectures en cours : « Chargement… », jamais « Aucun jalon à venir » ni « Aucune proposition » ni « Aucune activité »', () => {
    Q.pending = ['phases.overview', 'proposals.list', 'history.list'];
    const page = cockpit();
    expect(card(page, 'prochain-jalon')).toContain(READ_LOADING);
    expect(page).not.toContain('Aucun jalon à venir');
    expect(page).not.toContain('Aucune proposition en attente');
    expect(page).not.toContain('Aucune activité');
    expect(page).not.toContain(READ_RETRY);
  });
});

describe('RCI-03 — clôture du projet', () => {
  it('lecture de l’état de la clôture en échec : la section reste, avec le bandeau et « Réessayer »', () => {
    Q.failing = ['projects.closureOverview'];
    const page = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ClosurePanel, { ctx, project })));
    expect(page).toContain('Clôture du projet');
    expect(page).toContain(readFailedTitle('l’état de la clôture du projet'));
    expect(page).toContain(READ_RETRY);
  });

  it('lecture en cours : rien (comme avant)', () => {
    Q.pending = ['projects.closureOverview'];
    expect(renderToStaticMarkup(createElement(ToastProvider, null, createElement(ClosurePanel, { ctx, project })))).not.toContain('closure-panel');
  });
});
