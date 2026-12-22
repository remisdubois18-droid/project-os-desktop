/**
 * Tranche PIL-B : les boutons du pilotage suivent le statut du projet (actif, clôturé, archivé). Rendu statique des écrans,
 * `useQuery` simulé selon la lecture demandée.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

let overview: unknown = null;
let closure: unknown = null;
let workload: unknown = null;
let shared: unknown = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.workload')) return q(shared);
    if (src.includes('finance.workload') && src.includes('configured')) return q([]); // rappel des capacités des projets
    if (src.includes('finance.workload')) return q(workload);
    if (src.includes('resources.capacities')) return q([]);
    if (src.includes('phases.overview')) return { data: overview, error: null, loading: false, reload: () => undefined };
    if (src.includes('closureOverview')) return { data: closure, error: null, loading: false, reload: () => undefined };
    if (src.includes('baselines.list')) return { data: [], error: null, loading: false, reload: () => undefined };
    return { data: undefined, error: null, loading: false, reload: () => undefined };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { PhasesTab } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel } = await import('../../src/renderer/features/projects/ClosurePanel');
const { BaselinesTab } = await import('../../src/renderer/features/projects/BaselinesTab');
const { WorkloadTab } = await import('../../src/renderer/features/finance/WorkloadTab');
const { WorkloadPanel } = await import('../../src/renderer/features/portfolio/WorkloadPanel');

const project = (status: 'active' | 'closed' | 'archived') => ({ id: 'p1', name: 'Travaux', status, rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' });
const ctx = (status: 'active' | 'closed' | 'archived') =>
  ({ project: project(status), method: { definition: phasesMethod }, items: [], openItem: () => undefined, openTab: () => undefined }) as never;
const first = phasesMethod.phases[0]!;
const phaseOverview = {
  phases: phasesMethod.phases.map((p, i) => ({ key: p.key, label: p.label, status: i === 0 ? 'current' : 'upcoming', enteredAt: null, exitedAt: null, plannedEnd: null, suggestedEnd: '2099-01-31', suggestionBasis: 'exemple' })),
  current: first.key,
  milestoneLabel: first.exit?.label ?? 'Jalon',
  checks: [],
  canApprove: true,
  derogable: false,
  decisions: [],
  roles: [{ key: 'sponsor', label: 'Sponsor', description: null, person: null, accountId: null, inMethod: true, phases: [] }],
};
const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));

describe('PIL-B — onglet « Phases et jalons »', () => {
  overview = phaseOverview;

  it('projet actif : « Décider le jalon… », date prévue et rôle modifiables', () => {
    const html = render(createElement(PhasesTab, { ctx: ctx('active') }));
    expect(html).toContain('Décider le jalon…');
    expect(html).toContain('Date prévue du jalon');
    expect(html).toContain('Utiliser cette date');
    expect(html).toContain('Personne du rôle « Sponsor »');
  });

  it('projet clôturé : aucun bouton d’écriture', () => {
    const html = render(createElement(PhasesTab, { ctx: ctx('closed') }));
    expect(html).not.toContain('Décider le jalon…');
    expect(html).not.toContain('Utiliser cette date');
    expect(html).not.toContain('Personne du rôle « Sponsor »');
  });
});

describe('PIL-B — clôture, archivage, réouverture', () => {
  closure = { status: 'active', phasesComplete: true, checks: [], canClose: true, derogable: false, decisions: [] };
  const panel = (status: 'active' | 'closed' | 'archived') => {
    closure = { ...(closure as object), status };
    return render(createElement(ClosurePanel, { ctx: ctx(status), project: project(status) as never }));
  };

  it('projet actif : « Clôturer » proposé', () => {
    expect(panel('active')).toContain('Clôturer le projet…');
  });

  it('projet clôturé : « Rouvrir » et « Archiver »', () => {
    const html = panel('closed');
    expect(html).toContain('Rouvrir le projet…');
    expect(html).toContain('>Archiver<');
    expect(html).not.toContain('Clôturer le projet…');
  });

  it('projet archivé : « Sortir des archives »', () => {
    const html = panel('archived');
    expect(html).toContain('Sortir des archives');
    expect(html).not.toContain('Rouvrir le projet…');
  });
});

describe('PIL-B — références', () => {
  it('« Créer une référence… » proposé ; la référence de constat est annoncée', () => {
    const html = render(createElement(BaselinesTab, { ctx: ctx('active') }));
    expect(html).toContain('Créer une référence…');
    expect(html).toContain('référence de simple constat');
  });
});

describe('PIL-B — charge du projet et charge partagée', () => {
  const period = { key: '2026-W45', label: 'S45', start: '2026-11-02', end: '2026-11-08' };
  const resource = { resource: 'Lou', label: 'Lou', capacity: 3, cells: [{ period: period.key, load: 2, capacity: 3, overload: false, contributions: [] }], total: 2, unscheduled: 0, overloadedPeriods: 0 };
  workload = { configured: true, issues: [], unit: 'j', period: 'week', periods: [period], resources: [resource], unscheduled: [], explanations: [], alerts: [], ignoredCapacities: [] };
  shared = {
    period: 'week',
    includeClosed: false,
    groups: [{ unit: 'j', periods: [period], resources: [{ ...resource, byProject: [{ projectId: 'p1', projectName: 'Travaux', total: 2 }] }], unscheduled: [] }],
    projects: [{ projectId: 'p1', projectName: 'Travaux', configured: true, unit: 'j', reason: null }],
    alerts: [],
    nameWarnings: [],
    explanations: [],
  };

  it('charge du projet (D-328) : la capacité de la personne se saisit quand le projet est modifiable', () => {
    const html = render(createElement(WorkloadTab, { ctx: ctx('active') }));
    expect(html).toMatch(/<input[^>]*type="number"/);
    expect(html).toContain('Capacité de la personne');
  });

  it('charge partagée (D-328) : la capacité de chaque personne se saisit ici aussi, pour tous les projets', () => {
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(html).toContain('Capacité de Lou (j par semaine, pour tous les projets)');
  });
});
