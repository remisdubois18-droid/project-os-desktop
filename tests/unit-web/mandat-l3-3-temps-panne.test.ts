/**
 * Mandat D-288, lot 3, point 7 (tranche l3-3) — l'écran (`CockpitView.tsx`, encart « Avancement ») quand la lecture du tableau « Temps »
 * (`timesheets.summary`) échoue ou n'est pas permise : la phrase `MEASURE_TIMES_UNREAD_TEXT` est affichée à la place de la charge réalisée
 * et du reste à faire, jamais « Lecture des temps saisis… » sans fin, jamais un zéro. Et, lecture réussie : la phrase d'écart entre la base
 * de la part et le prévu de l'onglet « Temps » est dans l'encart.
 *
 * Rendu statique (`react-dom/server`, sans DOM). `useQuery` est remplacé par un double fidèle à `src/renderer/api/hooks.ts` : un premier
 * rendu recueille les lectures, l'essai attend leur issue réelle (résolue → `data` ; rejetée → `error`, `data` indéfini), puis un second
 * rendu les rend dans le même ordre d'appel.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withoutTags } from '../helpers/texte-html';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  fetchers: [] as (() => Promise<unknown>)[],
  settled: null as null | { data: unknown; error: unknown }[],
  next: 0,
  /** Rang (ordre d'appel de `useQuery`) de la lecture `timesheets.summary`. */
  timesIndex: -1,
  calledTimes: false,
  /** Réponse de `timesheets.summary` : une promesse (résolue ou rejetée). */
  timesheets: (): Promise<unknown> => Promise.resolve(null),
}));

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => Promise<unknown>) => {
    const i = Q.next++;
    const reload = () => undefined;
    if (Q.settled) return { data: Q.settled[i]?.data, error: Q.settled[i]?.error ?? null, loading: false, reload };
    Q.fetchers.push(fetcher);
    return { data: undefined, error: null, loading: true, reload };
  },
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => null, projectDashboard: () => null, hasOwnDashboard: () => false, save: async () => undefined, reset: async () => undefined }),
}));
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  call: (m: string) => {
    if (m !== 'timesheets.summary') return Promise.resolve(['proposals.list', 'history.list'].includes(m) ? [] : null);
    Q.calledTimes = true;
    return Q.timesheets();
  },
}));
vi.mock('../../src/renderer/features/registry', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/features/registry')>();
  return { ...real, cockpitCards: () => [], projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { MEASURE_TIMES_UNREAD_TEXT, measureBasisText } = await import('../../src/core/domain/cockpit');
const { withRecommendedFinance } = await import('../../src/core/finance');
const { resolveFinanceConfig } = await import('../../src/core/finance/config');
const { simpleMethod_1_3_0 } = await import('../../src/core/methods/builtin');
const { summarize } = await import('../../src/core/timesheets');
const { ApiError } = await import('../../src/renderer/api/client');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod_1_3_0, key: 'test.l3-3-ecran', version: '1.0.0' });
const workload = resolveFinanceConfig(def).config!.workload!;

const item = (id: string, state: string, fields: FieldValues, parentId?: string): Item =>
  ({
    id,
    projectId: 'p',
    typeKey: 'action',
    ref: `A-${id}`,
    title: id,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    ...(parentId ? { parentId } : {}),
  }) as Item;

const recette = (): Item[] => [item('1', 'terminee', { charge: 1 }), item('2', 'a_faire', { charge: 9 })];

function html(items: Item[]): string {
  const ctx = {
    project: { id: 'p', name: 'Projet', code: null, status: 'active', methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, name: def.name, definition: def },
    items,
    moduleData: {},
    openItem: () => undefined,
    showView: () => undefined,
    showTab: () => undefined,
    createItem: () => undefined,
  } as never;
  Q.next = 0;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
}

/** Rend l'écran une fois les lectures terminées (issue réelle de chaque appel, comme `useQuery`). */
async function settledHtml(items: Item[]): Promise<string> {
  Q.fetchers = [];
  Q.settled = null;
  html(items);
  Q.settled = await Promise.all(
    Q.fetchers.map((f, i) => {
      Q.calledTimes = false;
      const p = f();
      if (Q.calledTimes) Q.timesIndex = i;
      return p.then((data) => ({ data, error: null }), (error: unknown) => ({ data: undefined, error }));
    }),
  );
  return html(items);
}

const measure = (page: string, key: string): string => {
  const m = new RegExp(`data-measure="${key}"[^>]*>([\\s\\S]*?)</(dd|ul|p)>`).exec(page);
  return m ? withoutTags(m[1]!) : '';
};

beforeEach(() => {
  Q.timesheets = () => Promise.resolve(null);
});

describe('mandat-l3-3 — lecture du tableau « Temps » en échec, à l’écran', () => {
  it('appel rejeté (panne du service) : la phrase est affichée, jamais « Lecture des temps saisis… » sans fin', async () => {
    Q.timesheets = () => Promise.reject(new ApiError('INTERNAL', 'Panne simulée.'));
    const page = await settledHtml(recette());
    expect(measure(page, 'part-charge')).toContain('10 %');
    for (const key of ['charge-realisee', 'reste']) {
      expect(measure(page, key)).toBe(MEASURE_TIMES_UNREAD_TEXT);
      expect(measure(page, key)).not.toContain('Lecture des temps saisis');
    }
  });

  it('lecture réussie puis échec au rechargement (`useQuery` garde l’ancien tableau et pose l’erreur) : l’ancien tableau n’est plus montré', async () => {
    const items = recette();
    Q.timesheets = () => Promise.resolve(summarize(def, workload, items, [], []));
    expect(measure(await settledHtml(items), 'reste')).toBe('9 j');
    Q.settled![Q.timesIndex] = { data: Q.settled![Q.timesIndex]!.data, error: new ApiError('INTERNAL', 'Panne simulée.') };
    const page = html(items);
    expect(measure(page, 'charge-realisee')).toBe(MEASURE_TIMES_UNREAD_TEXT);
    expect(measure(page, 'reste')).toBe(MEASURE_TIMES_UNREAD_TEXT);
  });

  it('lecture non permise (aucun appel, résultat vide) : la même phrase', async () => {
    Q.timesheets = () => Promise.resolve(null);
    const page = await settledHtml(recette());
    expect(measure(page, 'charge-realisee')).toBe(MEASURE_TIMES_UNREAD_TEXT);
    expect(measure(page, 'reste')).toBe(MEASURE_TIMES_UNREAD_TEXT);
  });

  it('pendant la lecture : « Lecture des temps saisis… » ; lecture réussie : la charge réalisée et le reste', async () => {
    const items = recette();
    Q.fetchers = [];
    Q.settled = null;
    expect(measure(html(items), 'charge-realisee')).toBe('Lecture des temps saisis…');
    Q.timesheets = () => Promise.resolve(summarize(def, workload, items, [], []));
    const page = await settledHtml(items);
    expect(measure(page, 'charge-realisee')).toBe('Aucun temps saisi');
    expect(measure(page, 'reste')).toBe('9 j');
  });

  it('parent chargé avec des sous-éléments chargés : l’écart entre la base de la part et le prévu de l’onglet « Temps » est dit dans l’encart', async () => {
    const items = [item('P', 'en_cours', { charge: 50 }), item('1', 'terminee', { charge: 1 }, 'P'), item('2', 'a_faire', { charge: 9 }, 'P')];
    Q.timesheets = () => Promise.resolve(summarize(def, workload, items, [], []));
    const page = await settledHtml(items);
    expect(measure(page, 'part-charge')).toContain('1 j sur 10 j prévus');
    expect(measure(page, 'reste')).toBe('59 j');
    expect(measure(page, 'notes').replace(/&#x27;|&#39;/g, "'")).toContain(measureBasisText(10, 60, 'j'));
  });
});
