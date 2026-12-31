/**
 * Tableau de bord à l'écran : « À venir » est un encart comme les autres et liste tous les types à échéance (coherence-11, coherence-12),
 * un jalon dépassé est dit dans « Prochain jalon » (coherence-8), « Voir le détail » nomme l'encart qu'il contient (G-transverse-28) et
 * « En retard » a le même nombre que le fichier exporté (G-transverse-29). Rendu statique, lectures données.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DashboardOverlay } from '../../src/core/ui/layout';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const state: { overlay: DashboardOverlay | null; phases: unknown } = { overlay: null, phases: null };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: String(fn).includes('phases.overview') ? state.phases : undefined, error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => state.overlay, projectDashboard: () => state.overlay, hasOwnDashboard: () => false, save: async () => undefined, reset: async () => undefined }),
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { simpleMethod, phasesMethod } = await import('../../src/core/methods/builtin');
const { addDays, formatDateFr, toIsoDate } = await import('../../src/core/domain/dates');
const { computeCockpit } = await import('../../src/core/domain/cockpit');
const { dashboardExportPlan, dashboardPrintDocument } = await import('../../src/core/documents/dashboard-print');

const TODAY = toIsoDate(new Date());
let n = 0;
const item = (typeKey: string, etat: string, fields: Item['fields'], title: string): Item =>
  ({ id: `i-${++n}`, projectId: 'p', typeKey, ref: `X-${n}`, title, state: etat, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;

function screen(def: MethodDefinition, items: Item[], status = 'active'): string {
  const ctx = {
    project: { id: 'p', name: 'Projet', code: null, status, methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, name: def.name, definition: def },
    items,
    moduleData: {},
    openItem: () => undefined,
    showView: () => undefined,
    showTab: () => undefined,
    createItem: () => undefined,
  } as never;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(CockpitView, { ctx })));
}
const card = (page: string, id: string) => {
  const at = page.search(new RegExp(`<section[^>]*data-cockpit="${id}"`));
  return at < 0 ? '' : page.slice(at, page.indexOf('</section>', at)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};
const phases = (plannedEnd: string | null) => ({ phases: phasesMethod.phases.map((p, i) => ({ key: p.key, label: p.label, plannedEnd: i === 0 ? plannedEnd : null })), current: phasesMethod.phases[0]!.key, milestoneLabel: 'Lancement décidé', checks: [] });

beforeEach(() => {
  state.overlay = null;
  state.phases = null;
});

const RISK = item('risque', 'identifie', { echeance_traitement: addDays(TODAY, 5) }, 'Fournisseur défaillant');
const LATE = [item('risque', 'identifie', { echeance_traitement: addDays(TODAY, -3) }, 'Risque en retard'), item('action', 'bloquee', { echeance: addDays(TODAY, -5) }, 'Action bloquée en retard')];
const MEP = item('mise_en_production', 'preparee', { debut: addDays(TODAY, -5) }, 'Ouverture au public');

describe('encart « À venir »', () => {
  it('annonce un risque qui arrive à échéance, entre « En retard » et « Décisions attendues »', () => {
    const page = screen(simpleMethod, [RISK, ...LATE]);
    expect(card(page, 'a-venir')).toContain('À venir 1');
    expect(card(page, 'a-venir')).toContain('Fournisseur défaillant');
    const order = [...page.matchAll(/data-cockpit="([^"]+)"/g)].map((m) => m[1]);
    expect(order.slice(0, 4)).toEqual(['blocages', 'retards', 'a-venir', 'decisions']);
  });

  it('sans rien à venir : masqué, comme les autres encarts vides', () => {
    expect(screen(simpleMethod, LATE)).toMatch(/<section[^>]*data-cockpit="a-venir" hidden/);
  });

  it('tableau de bord personnalisé : l’encart y est, avec son nom', () => {
    state.overlay = { format: 'project-os/ui-dashboard', version: 1, methodKey: simpleMethod.key, seenMethodVersion: simpleMethod.version, order: [], hidden: [], known: [] };
    const page = screen(simpleMethod, [RISK]);
    expect(page).toContain('data-block="builtin:a-venir"');
    expect(card(page, 'a-venir')).toContain('Fournisseur défaillant');
  });
});

describe('« En retard » : même nombre à l’écran et dans le fichier', () => {
  it('élément bloqué compris', () => {
    const plan = dashboardExportPlan({ def: simpleMethod, moduleData: {}, overlay: null, methodVersion: simpleMethod.version });
    const doc = dashboardPrintDocument({ projectName: 'Projet', projectCode: null, today: TODAY, projectActive: true, def: simpleMethod, cockpit: computeCockpit(simpleMethod, LATE, TODAY), items: LATE, cards: plan.cards, omitted: plan.omitted, footer: '' });
    expect(card(screen(simpleMethod, LATE), 'retards')).toContain('En retard 2');
    expect(doc.tables.some((t) => t.heading === 'En retard (2)')).toBe(true);
  });
});

describe('encart « Prochain jalon » : un jalon dont la date est passée', () => {
  const said = `le ${formatDateFr(addDays(TODAY, -5))} 5 jours de retard`;
  it('est dit, avec le prochain à venir', () => {
    const next = item('mise_en_production', 'preparee', { debut: addDays(TODAY, 20) }, 'Deuxième ouverture');
    const text = card(screen(simpleMethod, [MEP, next]), 'prochain-jalon');
    expect(text).toContain('Ouverture au public');
    expect(text).toContain(said);
    expect(text).toContain('Deuxième ouverture');
    expect(text).not.toContain('Aucun jalon à venir');
  });

  it('méthode à étapes : dit aussi, sans cacher la fin de l’étape', () => {
    state.phases = phases(addDays(TODAY, 30));
    const text = card(screen(phasesMethod, [MEP]), 'prochain-jalon');
    expect(text).toContain(said);
    expect(text).toContain('Lancement décidé');
  });

  it('un jalon sans nom ne répète pas le nom de l’étape ; un jalon nommé la dit (SDN-10)', () => {
    const label = phasesMethod.phases[0]!.label;
    state.phases = { ...phases(null), milestoneLabel: `Fin de l’étape « ${label} »` };
    const text = card(screen(phasesMethod, []), 'prochain-jalon');
    expect(text).toContain(`Fin de l’étape « ${label} »`);
    expect(text.split(label)).toHaveLength(2);
    state.phases = phases(null);
    expect(card(screen(phasesMethod, []), 'prochain-jalon')).toContain(`Lancement décidé (fin de l’étape « ${label} »)`);
  });

  it('projet clôturé : plus d’alerte', () => {
    expect(card(screen(simpleMethod, [MEP], 'closed'), 'prochain-jalon')).not.toContain('de retard');
  });
});

describe('« Voir le détail »', () => {
  it('nomme l’encart « Dernières modifications » par son nom', () => {
    const page = screen(simpleMethod, []);
    const summary = /data-testid="cockpit-voir-detail"[^>]*><summary>(.*?)<\/summary>/.exec(page)![1]!;
    expect(summary).toContain('dont « Dernières modifications »');
    expect(summary).not.toContain('activité récente');
  });
});
