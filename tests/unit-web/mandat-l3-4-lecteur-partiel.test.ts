/**
 * Mandat D-288, tranche l3-4 (L3.7-b), relecture R6 — l'écran (`CockpitView.tsx`, encart « Avancement ») d'un compte qui ne lit pas
 * chaque élément du projet : sous les quatre mesures, le dépliant « Unité, date d'arrêté, exclusions et sources » dit des sources
 * « que votre compte lit », jamais « du projet » ; un compte qui lit tout le projet lit « du projet ». Réponse de l'aide commune
 * `useReadsEachItem` encore inconnue : aucun dépliant (rien n'est dit comme complet).
 *
 * Rendu statique (`react-dom/server`, sans DOM), même double de `useQuery` que `mandat-l3-3-temps-panne.test.ts` : un premier rendu
 * recueille les lectures, l'essai attend leur issue réelle, puis un second rendu les rend dans le même ordre. L'aide commune
 * `useReadsEachItem` est remplacée par sa réponse (oui, non, pas encore lue) : en V1 (D-313), « non » est la réponse pour une copie
 * reçue, qui ne porte qu'une partie des éléments. Seul `call` est simulé (`timesheets.summary` rend le résumé de l'essai).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  fetchers: [] as (() => Promise<unknown>)[],
  settled: null as null | { data: unknown; error: unknown }[],
  next: 0,
  /** Réponse de l'aide commune « le compte lit chaque élément du projet » (`null` : pas encore lue). */
  readsEach: null as boolean | null,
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
vi.mock('../../src/renderer/features/projects/reads-each-item', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useReadsEachItem: () => Q.readsEach,
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => null, save: async () => undefined, reset: async () => undefined }),
}));
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  call: (m: string) => (m === 'timesheets.summary' ? Q.timesheets() : Promise.resolve(null)),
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

/** Ce que lit le compte : deux actions (1 j terminée, 9 j à faire). */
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
  return m ? m[1]!.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, '’') : null;
};

describe('mandat-l3-4 — dépliant des indicateurs du jour, compte limité (relecture R6)', () => {
  it('compte qui ne lit pas chaque élément : sources « que votre compte lit », jamais « du projet »', async () => {
    Q.readsEach = false;
    const list = items();
    Q.timesheets = () => Promise.resolve(summarize(def, workload, list, [], []));
    const text = indicators(await settledHtml(list));
    expect(text).not.toBeNull();
    expect(text).toContain('Sources : éléments « Actions » que votre compte lit (2)');
    expect(text).toContain('Sources : charge prévue des éléments que votre compte lit');
    expect(text).not.toContain('du projet');
  });

  it('témoin : compte qui lit chaque élément du projet — sources « du projet »', async () => {
    Q.readsEach = true;
    const list = items();
    Q.timesheets = () => Promise.resolve(summarize(def, workload, list, [], []));
    const text = indicators(await settledHtml(list));
    expect(text).toContain('Sources : éléments « Actions » du projet (2)');
    expect(text).not.toContain('que votre compte lit');
  });

  it('réponse de l’aide pas encore lue : aucun dépliant (rien n’est dit comme complet)', async () => {
    Q.readsEach = null;
    const list = items();
    Q.timesheets = () => Promise.resolve(summarize(def, workload, list, [], []));
    expect(indicators(await settledHtml(list))).toBeNull();
  });
});
