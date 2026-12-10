/**
 * Mandat D-288, tranche jalons-suites (EXT-A-10, suite J1) : « Étapes et jalons → Rôles du projet » dit, pour chaque rôle, la sortie
 * d'étape, les points et la clôture qu'il décide, et s'ils sont réservés (`phases[].reserved`, `decides` de `ProjectRoleView`). Rendu
 * réel par `react-dom/server`, montage de `mandat-j4a-roles.test.ts`. Rôle sans décision : rendu d'avant, au caractère près.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MilestoneApprovalView, PhaseOverview, ProjectRoleAbsenceView, ProjectRoleView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

type Rights = ((m: string) => boolean) | null;
let rights: Rights = null;
let overview: unknown = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return { data: rights ? { can: rights } : undefined, error: null, loading: rights === null, reload: () => undefined };
    if (src.includes('phases.overview')) return q(overview);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const tab = await import('../../src/renderer/features/projects/PhasesTab');
const { PhasesTab, ApprovalNote } = tab;

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const allow = (...denied: string[]): Rights => (m) => !denied.includes(m);

const def = (() => {
  const d = structuredClone(phasesMethod) as MethodDefinition;
  return { ...d, key: 'user.jalons_suites_ecran', version: '1.0.0', projectRoles: [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }] } as MethodDefinition;
})();
const ctx = (status = 'active') =>
  ({
    project: { id: 'p1', name: 'Square', status, rev: 3, methodKey: def.key, methodVersion: def.version },
    method: { definition: def },
    items: [],
    openItem: () => undefined,
  }) as never;

const abs = (id: string, from: string, to: string, state: ProjectRoleAbsenceView['state'], extra: Partial<ProjectRoleAbsenceView> = {}): ProjectRoleAbsenceView => ({
  id,
  from,
  to,
  holder: { person: 'Marie Martin', accountId: null },
  delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }],
  state,
  ...extra,
});
const roles = (absences?: ProjectRoleAbsenceView[]): ProjectRoleView[] => [
  { key: 'resp_budget', label: 'Responsable du budget', description: null, person: 'Marie Martin', accountId: null, inMethod: true, phases: [], ...(absences ? { absences } : {}) },
  { key: 'suppleant', label: 'Suppléant', description: null, person: null, accountId: null, inMethod: true, phases: [] },
];
const view = (r: ProjectRoleView[]): PhaseOverview =>
  ({ phases: [], current: null, milestoneLabel: null, checks: [], canApprove: false, derogable: false, decisions: [], roles: r, points: [], missingPoints: [] }) as unknown as PhaseOverview;
/** Section « Rôles du projet » seule. */
const section = (html: string) => {
  const start = html.indexOf('<section class="card" aria-labelledby="project-roles-title"');
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf('</section>', start) + '</section>'.length);
};
const rolesHtml = (r: ProjectRoleView[], can: Rights, status = 'active') => {
  rights = can;
  overview = view(r);
  return section(render(createElement(PhasesTab, { ctx: ctx(status) })));
};

const decider = (over: Partial<ProjectRoleView>): ProjectRoleView[] => {
  const r = roles();
  return [{ ...r[0]!, ...over }, r[1]!];
};
const usesCell = (html: string, key: string) => {
  const row = html.slice(html.indexOf(`<tr data-role="${key}"`));
  const start = row.indexOf('<td class="small">');
  return text(row.slice(start, row.indexOf('</td>', start)));
};

describe('jalons-suites — « Rôles du projet » : ce que chaque rôle décide', () => {
  it('sortie réservée, point réservé, clôture indicative : chacun dit, avec la réserve', () => {
    const html = rolesHtml(
      decider({
        phases: [
          { key: 'cadrage', label: 'Cadrage', as: 'owner' },
          { key: 'cadrage', label: 'Cadrage', as: 'decider', reserved: true },
        ],
        decides: [
          { kind: 'point', phaseKey: 'cadrage', pointKey: 'pt_arbitrage', label: 'Arbitrage budgétaire', reserved: true },
          { kind: 'closure', phaseKey: null, pointKey: null, label: 'Clôture du projet', reserved: false },
        ],
      }),
      allow(),
    );
    expect(usesCell(html, 'resp_budget')).toBe(
      'pilote de « Cadrage » ; décide le jalon de « Cadrage » (approbation réservée) ; décide le point « Arbitrage budgétaire » (approbation réservée) ; décide la clôture « Clôture du projet »',
    );
  });

  it('en lecture seule : mêmes mots', () => {
    const html = rolesHtml(decider({ phases: [], decides: [{ kind: 'point', phaseKey: 'cadrage', pointKey: 'pt_info', label: 'Point d’information', reserved: false }] }), allow('phases.assignRole'));
    expect(usesCell(html, 'resp_budget')).toBe('décide le point « Point d’information »');
  });

  it('rôle sans décision ni réserve : rendu d’avant au caractère près (cellule « — », « décide le jalon de » d’avant)', () => {
    const base = rolesHtml(roles(), allow());
    expect(usesCell(base, 'resp_budget')).toBe('—');
    const exitOnly = rolesHtml(decider({ phases: [{ key: 'cadrage', label: 'Cadrage', as: 'decider' }] }), allow());
    expect(usesCell(exitOnly, 'resp_budget')).toBe('décide le jalon de « Cadrage »');
  });
});
