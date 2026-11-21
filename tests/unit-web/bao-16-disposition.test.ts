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
  // Encarts de modules rendus vides, mais repérables (`data-cockpit`, comme `DashboardCard`) pour le rendu par défaut (m4).
  const { createElement: h } = await import('react');
  return { ...real, cockpitCards: () => real.cockpitCards().map((c) => ({ ...c, render: () => h('section', { 'data-cockpit': `module:${c.key}` }) })), projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { dashboardExportPlan } = await import('../../src/core/documents/dashboard-print');
const { dashboardExportSections } = await import('../../src/renderer/components/print/DashboardExportButton');
const { BUILTIN_METHODS } = await import('../../src/core/methods/builtin');
const { hybride_1_0_0 } = await import('../../src/core/methods/library/hybride-1.0.0');
const { MODULE_DASHBOARD_CARDS } = await import('../../src/core/domain/dashboard');
const { composedCardIds } = await import('../../src/core/ui/dashboard');
const { dashboardExportText, DASHBOARD_SECTION_METHODS } = await import('../../src/renderer/components/print/DashboardExportButton');

const emptyOverlay = (def: MethodDefinition, over: Partial<DashboardOverlay> = {}): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: def.key, seenMethodVersion: def.version, order: [], hidden: [], known: [], ...over });

/** Identifiants des encarts affichés par l'écran, dans l'ordre (`data-card-id` du quadrillage personnel). */
function screenHtml(def: MethodDefinition, moduleData: Record<string, boolean>): string {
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
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
}
function screenIds(def: MethodDefinition, moduleData: Record<string, boolean>): string[] {
  return [...screenHtml(def, moduleData).matchAll(/<div[^>]*data-card-id="([^"]+)"/g)].map((m) => m[1]!);
}

/**
 * Rendu **sans disposition personnelle** (m4 : quadrillages fixes de `CockpitView.tsx`, ou composition de la méthode) :
 * encarts relus dans l'ordre par leur `data-cockpit` (`DashboardCard` : la clé de l'encart fixe ; `vue-<rang>-<vue>` pour
 * une liste de vue ; `module:<clé>` pour les encarts de modules rendus par l'essai).
 */
function defaultScreenIds(def: MethodDefinition, moduleData: Record<string, boolean>): string[] {
  const composed = def.dashboard ? composedCardIds(def.dashboard.cards) : [];
  return [...screenHtml(def, moduleData).matchAll(/data-cockpit="([^"]+)"/g)].map((m) => {
    const id = m[1]!;
    if (id.startsWith('module:')) return id;
    const view = /^vue-(\d+)-/.exec(id);
    return view ? composed[Number(view[1]) - 1]! : `builtin:${id}`;
  });
}

/** Identifiants du plan, avec les encarts affichés non repris remis à leur place (nommés par leur libellé). */
function planIds(def: MethodDefinition, moduleData: Record<string, boolean>, overlay: DashboardOverlay): { cards: string[]; omitted: string[] } {
  const plan = dashboardExportPlan({ def, moduleData, overlay, methodVersion: def.version });
  return { cards: plan.cards.map((c) => c.id), omitted: plan.omitted.map((o) => o.label) };
}

const labelOf = (id: string) => MODULE_DASHBOARD_CARDS.find((c) => `module:${c.key}` === id)?.label;
/** Méthode fournie d'office avec le bloc `modules.procurement` : encart « Marchés et achats » affiché (étape E4). */
const withProcurement = (def: MethodDefinition): MethodDefinition => ({ ...def, key: `${def.key}.marches`, modules: { ...(def.modules ?? {}), procurement: {} } });

beforeEach(() => {
  state.overlay = null;
  state.allowed = new Set();
});

describe('écran et export : mêmes encarts, même ordre', () => {
  const methods: MethodDefinition[] = [...BUILTIN_METHODS, hybride_1_0_0, withProcurement(BUILTIN_METHODS[0]!)];
  for (const def of methods) {
    for (const moduleData of [{}, { documents: true }] as Record<string, boolean>[]) {
      it(`${def.key}@${def.version}, moduleData ${JSON.stringify(moduleData)}`, () => {
        state.overlay = emptyOverlay(def);
        const screen = screenIds(def, moduleData);
        expect(screen.length).toBeGreaterThan(0);
        const plan = planIds(def, moduleData, state.overlay);
        // Étapes E1 à E4 faites : tous les encarts de l'écran sont repris, dans son ordre ; rien d'omis.
        expect(plan.cards).toEqual(screen);
        expect(plan.omitted).toEqual([]);
        expect(screen.filter((id) => labelOf(id) === undefined && id.startsWith('module:'))).toEqual([]);
      });
      it(`${def.key}@${def.version}, moduleData ${JSON.stringify(moduleData)}, sans disposition personnelle (rendu par défaut, m4)`, () => {
        state.overlay = null;
        const screen = defaultScreenIds(def, moduleData);
        expect(screen.length).toBeGreaterThan(0);
        const plan = dashboardExportPlan({ def, moduleData, overlay: null, methodVersion: def.version });
        expect(plan.cards.map((c) => c.id)).toEqual(screen);
        expect(plan.omitted).toEqual([]);
      });
    }
  }

  it('l’encart « Marchés et achats » est à l’écran et dans le plan avec le bloc, absent des deux sans lui', () => {
    const def = BUILTIN_METHODS[0]!;
    expect(defaultScreenIds(withProcurement(def), {})).toContain('module:procurement');
    expect(defaultScreenIds(def, {})).not.toContain('module:procurement');
    expect(defaultScreenIds(def, {})).toContain('module:reports');
  });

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
    // Étape E5 : l'encart « Budget » affiché demande aussi son graphique (`budgetChart`, même droit `finance.budget`).
    expect((await dashboardExportSections(shown, 'p')).sort()).toEqual(['budget', 'budgetChart', 'milestone', 'risks'].sort());
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: emptyOverlay(def, { hidden: ['module:finance'] }), methodVersion: def.version });
    expect(await dashboardExportSections(hidden, 'p')).not.toContain('budget');
    expect(await dashboardExportSections(hidden, 'p')).not.toContain('budgetChart');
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

describe('étapes E3 et E4 : « Météo du projet » et « Marchés et achats » demandés par l’écran', () => {
  it('chacun demandé seulement s’il est affiché et que le compte lit `report.latest` / `procurement.summary`', async () => {
    expect(DASHBOARD_SECTION_METHODS.weather).toBe('report.latest');
    expect(DASHBOARD_SECTION_METHODS.procurement).toBe('procurement.summary');
    const def = withProcurement(BUILTIN_METHODS[0]!);
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
    state.allowed = new Set(['history.list']);
    expect(await dashboardExportSections(plan, 'p')).not.toContain('weather');
    expect(await dashboardExportSections(plan, 'p')).not.toContain('procurement');
    state.allowed = new Set(['report.latest', 'procurement.summary']);
    expect((await dashboardExportSections(plan, 'p')).sort()).toEqual(['procurement', 'weather']);
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: emptyOverlay(def, { hidden: ['module:reports', 'module:procurement'] }), methodVersion: def.version });
    expect(await dashboardExportSections(hidden, 'p')).toEqual([]);
  });
});

describe('m5 : la boîte ne parle d’« encarts non repris » que pour un encart futur inconnu', () => {
  it('encarts connus : aucune mention ; encart inconnu : nommé', () => {
    const def = withProcurement(BUILTIN_METHODS[0]!);
    const knownPlan = dashboardExportPlan({ def, moduleData: { documents: true }, overlay: null, methodVersion: def.version });
    const known = dashboardExportText(knownPlan, knownPlan.sections);
    expect([known.intro, ...known.notes].join(' ')).not.toMatch(/non repris/i);
    expect(known.intro).toContain('Météo du projet');
    expect(known.intro).toContain('Marchés et achats');
    const future: MethodDefinition = { ...def, dashboard: { cards: [{ kind: 'builtin', key: 'retards' }, { kind: 'module', key: 'encart-futur' }] } };
    const futurePlan = dashboardExportPlan({ def: future, moduleData: {}, overlay: null, methodVersion: def.version });
    const unknown = dashboardExportText(futurePlan, futurePlan.sections);
    expect(unknown.notes).toContain('Non repris dans le fichier : Encart d’un module.');
  });
});
