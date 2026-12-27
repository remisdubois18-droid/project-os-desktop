/**
 * Mandat D-288, tranche l3-4 (L3.7-b), relecture R6 — l'écran (`CockpitView.tsx`, encart « Avancement ») : sous les quatre
 * mesures, le dépliant « Unité, date d'arrêté, exclusions et sources » dit des sources « du projet ».
 *
 * Rendu statique (`react-dom/server`, sans DOM), même double de `useQuery` que `mandat-l3-3-temps-panne.test.ts` : un premier rendu
 * recueille les lectures, l'essai attend leur issue réelle, puis un second rendu les rend dans le même ordre. Seul `call` est simulé (`timesheets.summary` rend le résumé de l'essai).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withoutTags } from '../helpers/texte-html';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  fetchers: [] as (() => Promise<unknown>)[],
  settled: null as null | { data: unknown; error: unknown }[],
  next: 0,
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
  call: (m: string) => (m === 'timesheets.summary' ? Q.timesheets() : Promise.resolve(['proposals.list', 'history.list'].includes(m) ? [] : null)),
}));
vi.mock('../../src/renderer/features/registry', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/features/registry')>();
  return { ...real, cockpitCards: () => [], projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { withRecommendedFinance } = await import('../../src/core/finance');
const { resolveFinanceConfig } = await import('../../src/core/finance/config');
const { simpleMethod_1_3_0 } = await import('../../src/core/methods/builtin');
const { summarize } = await import('../../src/core/timesheets');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod_1_3_0, key: 'test.l3-4-ecran', version: '1.0.0' });
const workload = resolveFinanceConfig(def).config!.workload!;

const item = (id: string, state: string, fields: FieldValues): Item =>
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
  }) as Item;

/** Éléments du projet : deux actions (1 j terminée, 9 j à faire). */
const items = (): Item[] => [item('1', 'terminee', { charge: 1 }), item('2', 'a_faire', { charge: 9 })];

function html(list: Item[]): string {
  const ctx = {
    project: { id: 'p', name: 'Projet', code: null, status: 'active', methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, name: def.name, definition: def },
    items: list,
    moduleData: {},
    openItem: () => undefined,
    showView: () => undefined,
    showTab: () => undefined,
    createItem: () => undefined,
  } as never;
  Q.next = 0;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
}

async function settledHtml(list: Item[]): Promise<string> {
  Q.fetchers = [];
  Q.settled = null;
  html(list);
  Q.settled = await Promise.all(Q.fetchers.map((f) => f().then((data) => ({ data, error: null }), (error: unknown) => ({ data: undefined, error }))));
  return html(list);
}

/** Texte du dépliant des indicateurs (sans balises), ou `null` s'il n'est pas rendu. */
const indicators = (page: string): string | null => {
  const m = /data-testid="indicateurs-comite"[^>]*>([\s\S]*?)<\/details>/.exec(page);
  return m ? withoutTags(m[1]!).replace(/&#x27;|&#39;/g, '’') : null;
};

describe('mandat-l3-4 — dépliant des indicateurs du jour (relecture R6)', () => {

  it('sources « du projet », jamais un compte', async () => {
    const list = items();
    Q.timesheets = () => Promise.resolve(summarize(def, workload, list, [], []));
    const text = indicators(await settledHtml(list));
    expect(text).toContain('Sources : éléments « Actions » du projet (2)');
    expect(text).not.toContain('votre compte');
  });
});
