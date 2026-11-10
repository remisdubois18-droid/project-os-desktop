/**
 * CAL-g (D-136 Q1, Q6 (a), D-170) — ce que disent l'onglet « Charge » et la charge partagée : l'origine des jours de chaque ressource, la capacité de la
 * période dans la cellule **seulement quand elle est réduite**, et le rafraîchissement quand les jours de travail changent. L'écran ne compte rien : il
 * montre ce que le serveur rend (champs facultatifs `days` de ressource et `capacity` de cellule ; leur absence veut dire « rien à dire »).
 * Rendu statique (`useQuery` simulé selon la lecture demandée), comme `pil-boutons-droits.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { workloadCapacityLabel, workloadDaysLabel } from '../../src/core/finance';

let workload: unknown = null;
let shared: unknown = null;
let reloadWorkload: ((n: { entityKind: string; action: string; projectId: string | null }[]) => boolean) | null = null;
let reloadShared: ((n: { entityKind: string; action: string; projectId: string | null }[]) => boolean) | null = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>, _deps: unknown, reloadOn?: (n: never[]) => boolean) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('portfolio.setCapacity')) return q('yes');
    if (src.includes('portfolio.workload')) {
      reloadShared = (reloadOn as typeof reloadShared) ?? null;
      return q(shared);
    }
    if (src.includes('finance.workload') && src.includes('configured')) return q([]);
    if (src.includes('finance.workload')) {
      reloadWorkload = (reloadOn as typeof reloadWorkload) ?? null;
      return q(workload);
    }
    if (src.includes('portfolio.capacities')) return q([]);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { WorkloadTab } = await import('../../src/renderer/features/finance/WorkloadTab');
const { WorkloadPanel } = await import('../../src/renderer/features/portfolio/WorkloadPanel');

const ctx = { project: { id: 'p1', name: 'Travaux', status: 'active', rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' }, method: { definition: phasesMethod }, items: [], openItem: () => undefined, openTab: () => undefined } as never;
const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));

const period = { key: '2026-08-10', label: 'Semaine du 10/08/2026', start: '2026-08-10', end: '2026-08-16' };
const cell = (extra: object = {}) => ({ period: period.key, load: 2, overload: false, contributions: [], ...extra });
const resource = (name: string, days: object | undefined, capacity?: number) => ({
  resource: name,
  label: name,
  capacity: 5,
  cells: [cell(capacity === undefined ? {} : { capacity })],
  total: 2,
  unscheduled: 0,
  overloadedPeriods: 0,
  ...(days ? { days } : {}),
  byProject: [{ projectId: 'p1', projectName: 'Travaux', total: 2 }],
});
const resources = [
  resource('Claire', { origin: 'person', person: 'Claire' }, 3),
  resource('Dan', { origin: 'team', person: null }),
  resource('Eve', undefined),
  resource('Fay', { origin: 'default', person: null }),
  resource('Gus', { origin: 'calendar', person: null }),
];
const rowOf = (html: string, name: string) => html.split(`data-resource="${name}"`)[1]!.split('</tr>')[0]!;

describe('CAL-g — phrases', () => {
  it('origine des jours : celle de la personne, de l’équipe, du départ, du calendrier', () => {
    expect(workloadDaysLabel({ origin: 'person', person: 'Claire' })).toBe('jours de Claire');
    expect(workloadDaysLabel({ origin: 'team', person: null })).toBe('jours de l’équipe');
    expect(workloadDaysLabel({ origin: 'default', person: null })).toBe('lundi à vendredi hors fériés, jours de départ');
    expect(workloadDaysLabel({ origin: 'calendar', person: null })).toBe('jours du calendrier (jours de travail non lus)');
  });
  it('capacité de la période, avec l’unité', () => {
    expect(workloadCapacityLabel(3, 'j')).toBe('capacité de la période : 3 j');
    expect(workloadCapacityLabel(0, 'j')).toBe('capacité de la période : 0 j');
    expect(workloadCapacityLabel(3.33, 'j')).toBe('capacité de la période : 3,33 j');
  });
  it('aucune clé technique ni « (s) » dans les phrases', () => {
    for (const o of ['person', 'team', 'default', 'calendar', 'project'] as const) {
      const t = workloadDaysLabel({ origin: o, person: 'Claire' });
      expect(t).not.toMatch(/\(s\)|person|default|calendar|origin/);
    }
  });
});

describe('CAL-g — onglet « Charge »', () => {
  workload = { configured: true, issues: [], unit: 'j', period: 'week', periods: [period], resources: resources.map(({ byProject: _b, ...r }) => r), unscheduled: [], explanations: [], alerts: [], ignoredCapacities: [] };

  it('chaque ligne dit l’origine de ses jours ; une ressource sans `days` ne dit rien', () => {
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(rowOf(html, 'Claire')).toContain('jours de Claire');
    expect(rowOf(html, 'Dan')).toContain('jours de l’équipe');
    expect(rowOf(html, 'Fay')).toContain('lundi à vendredi hors fériés, jours de départ');
    expect(rowOf(html, 'Gus')).toContain('jours du calendrier (jours de travail non lus)');
    expect(rowOf(html, 'Eve')).not.toMatch(/jours de |lundi à vendredi|jours du calendrier/);
  });

  it('la capacité de la période n’est dite que dans la cellule où elle est réduite', () => {
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(html.match(/capacité de la période/g)).toHaveLength(1);
    expect(rowOf(html, 'Claire')).toContain('capacité de la période : 3 j');
    expect(rowOf(html, 'Dan')).not.toContain('capacité de la période');
  });

  it('se met à jour quand les jours de travail changent, ou quand le projet change ; pas pour un autre projet', () => {
    render(createElement(WorkloadTab, { ctx }));
    expect(reloadWorkload).not.toBeNull();
    expect(reloadWorkload!([{ entityKind: 'workcal_team', action: 'workcal.team_set', projectId: null }])).toBe(true);
    expect(reloadWorkload!([{ entityKind: 'workcal_person', action: 'workcal.person_set', projectId: null }])).toBe(true);
    expect(reloadWorkload!([{ entityKind: 'item', action: 'items.update', projectId: 'p1' }])).toBe(true);
    expect(reloadWorkload!([{ entityKind: 'item', action: 'items.update', projectId: 'autre' }])).toBe(false);
  });
});

describe('CAL-g — charge partagée', () => {
  shared = {
    period: 'week',
    includeClosed: false,
    groups: [{ unit: 'j', periods: [period], resources, unscheduled: [] }],
    projects: [{ projectId: 'p1', projectName: 'Travaux', configured: true, unit: 'j', reason: null }],
    alerts: [],
    nameWarnings: [],
    explanations: [],
  };

  it('chaque ligne dit l’origine de ses jours ; la capacité de la période seulement où elle est réduite', () => {
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(rowOf(html, 'Claire')).toContain('jours de Claire');
    expect(rowOf(html, 'Claire')).toContain('capacité de la période : 3 j');
    expect(rowOf(html, 'Dan')).toContain('jours de l’équipe');
    expect(rowOf(html, 'Eve')).not.toMatch(/jours de |lundi à vendredi|jours du calendrier/);
    expect(html.match(/capacité de la période/g)).toHaveLength(1);
  });

  it('se met à jour quand les jours de travail changent : aucune restriction de rafraîchissement (toute écriture validée relit la charge partagée, dont celle des jours de travail)', () => {
    reloadShared = () => false;
    render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(reloadShared).toBeNull();
  });
});
