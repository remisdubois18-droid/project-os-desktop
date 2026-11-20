/**
 * BAO-16, relance D-264/D-265, étape E1 (UC-15) — l'écran (`CockpitView.tsx`) et le plan de l'export
 * (`dashboardExportPlan`) rendent **les mêmes encarts dans le même ordre**, pour les méthodes fournies d'office et
 * `pret.hybride@1.0.0`, avec et sans `moduleData.documents` ; un encart masqué n'est pas mis dans `sections`.
 * Rendu statique (`react-dom/server`, sans DOM) : les lectures (`useQuery`) et la disposition (`usePrefs`) sont données ;
 * les encarts de modules sont ceux du registre réel (clés, rangs, conditions d'affichage), rendus vides.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DashboardOverlay } from '../../src/core/ui/layout';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const state: { overlay: DashboardOverlay | null; allowed: Set<string> } = { overlay: null, allowed: new Set() };
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => state.overlay, save: async () => undefined, reset: async () => undefined }),
}));
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  permissionFor: async (m: string) => (state.allowed.has(m) ? 'yes' : 'no'),
  callIfAllowed: async () => null,
  isAllowed: async () => false,
}));
vi.mock('../../src/renderer/features/registry', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/features/registry')>();
  return { ...real, cockpitCards: () => real.cockpitCards().map((c) => ({ ...c, render: () => null })), projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { dashboardExportPlan } = await import('../../src/core/documents/dashboard-print');
const { dashboardExportSections } = await import('../../src/renderer/components/print/DashboardExportButton');
const { BUILTIN_METHODS } = await import('../../src/core/methods/builtin');
const { hybride_1_0_0 } = await import('../../src/core/methods/library/hybride-1.0.0');
const { MODULE_DASHBOARD_CARDS } = await import('../../src/core/domain/dashboard');

const emptyOverlay = (def: MethodDefinition, over: Partial<DashboardOverlay> = {}): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: def.key, seenMethodVersion: def.version, order: [], hidden: [], known: [], ...over });

/** Identifiants des encarts affichés par l'écran, dans l'ordre (`data-card-id` du quadrillage personnel). */
function screenIds(def: MethodDefinition, moduleData: Record<string, boolean>): string[] {
  const ctx = {
    project: { id: 'p', name: 'Projet', code: null, status: 'active', methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, name: def.name, definition: def },
    items: [],
    moduleData,
    openItem: () => undefined,
    showView: () => undefined,
    showTab: () => undefined,
    createItem: () => undefined,
  } as never;
  const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
  return [...html.matchAll(/<div[^>]*data-card-id="([^"]+)"/g)].map((m) => m[1]!);
}

/** Identifiants du plan, avec les encarts affichés non repris remis à leur place (nommés par leur libellé). */
function planIds(def: MethodDefinition, moduleData: Record<string, boolean>, overlay: DashboardOverlay): { cards: string[]; omitted: string[] } {
  const plan = dashboardExportPlan({ def, moduleData, overlay, methodVersion: def.version });
  return { cards: plan.cards.map((c) => c.id), omitted: plan.omitted.map((o) => o.label) };
}

const labelOf = (id: string) => MODULE_DASHBOARD_CARDS.find((c) => `module:${c.key}` === id)?.label;

beforeEach(() => {
  state.overlay = null;
  state.allowed = new Set();
});

describe('écran et export : mêmes encarts, même ordre', () => {
  const methods: MethodDefinition[] = [...BUILTIN_METHODS, hybride_1_0_0];
  for (const def of methods) {
    for (const moduleData of [{}, { documents: true }] as Record<string, boolean>[]) {
      it(`${def.key}@${def.version}, moduleData ${JSON.stringify(moduleData)}`, () => {
        state.overlay = emptyOverlay(def);
        const screen = screenIds(def, moduleData);
        expect(screen.length).toBeGreaterThan(0);
        const plan = planIds(def, moduleData, state.overlay);
        // Encarts repris : ceux de l'écran, dans son ordre ; les autres sont nommés (étapes E2 à E4 de la relance).
        const notExported = screen.filter((id) => !plan.cards.includes(id));
        expect(screen.filter((id) => plan.cards.includes(id))).toEqual(plan.cards);
        expect(plan.cards.every((id) => screen.includes(id))).toBe(true);
        expect(notExported.map(labelOf)).toEqual(plan.omitted);
      });
    }
  }

  it('disposition personnelle (ordre changé, encart masqué) : même résultat à l’écran et dans le plan', () => {
    const def = BUILTIN_METHODS[0]!;
    state.overlay = emptyOverlay(def);
    const all = screenIds(def, {});
    expect(all.length).toBeGreaterThan(10);
    state.overlay = emptyOverlay(def, { order: [...all].reverse(), hidden: ['builtin:blocages'], known: all });
    const screen = screenIds(def, {});
    expect(screen[0]).toBe(all[all.length - 1]);
    expect(screen).not.toContain('builtin:blocages');
    const plan = planIds(def, {}, state.overlay);
    expect(screen.filter((id) => plan.cards.includes(id))).toEqual(plan.cards);
  });
});

describe('lectures demandées par l’écran', () => {
  it('un encart masqué n’est pas mis dans `sections` ; une lecture sans droit non plus', async () => {
    const def = hybride_1_0_0;
    state.allowed = new Set(['finance.budget', 'risks.register', 'proposals.list', 'history.list', 'phases.overview']);
    const shown = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    expect((await dashboardExportSections(shown, 'p')).sort()).toEqual(['budget', 'milestone', 'risks'].sort());
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: emptyOverlay(def, { hidden: ['module:finance'] }), methodVersion: def.version });
    expect(await dashboardExportSections(hidden, 'p')).not.toContain('budget');
    state.allowed.delete('risks.register');
    expect(await dashboardExportSections(shown, 'p')).not.toContain('risks');
  });
});

describe('étape E2 : « Documents à examiner » demandé par l’écran', () => {
  it('demandé seulement si l’encart est affiché et que `permissionFor(\'documents.list\')` rend « oui »', async () => {
    const def = BUILTIN_METHODS[0]!; // type Document : encart affiché
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    state.allowed = new Set(['finance.budget', 'risks.register', 'proposals.list', 'history.list']);
    expect(await dashboardExportSections(plan, 'p')).not.toContain('documents');
    state.allowed.add('documents.list');
    expect(await dashboardExportSections(plan, 'p')).toContain('documents');
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: emptyOverlay(def, { hidden: ['module:documents'] }), methodVersion: def.version });
    expect(await dashboardExportSections(hidden, 'p')).not.toContain('documents');
  });
});
