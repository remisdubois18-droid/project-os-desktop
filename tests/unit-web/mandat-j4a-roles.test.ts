/**
 * Mandat D-288, tranche j4a (S04-b, UC-09, UC-20 ; D-297) : écrans de l'absence datée du titulaire, rendu réel par `react-dom/server`.
 * - « Rôles du projet » : bouton « Absence du titulaire… » sur la ligne d'un rôle attribué, absences listées (en vigueur, à venir,
 *   passées, retirées) avec « Retirer » ; sans droit d'écrire : lecture seule, sans bouton ;
 * - fenêtre de saisie : deux dates, « Enregistrer », refus dit dans la fenêtre (règle unique du noyau, début après fin) ;
 * - `ApprovalNote` pendant l'absence : « Absence de Marie Martin du … au … : Luc Petit peut décider à sa place » ;
 * - sans absence : rendu identique à celui de la base, au caractère près (relevé sur `1362d06f`).
 * Le geste complet dans l'application assemblée : `tests/e2e/mandat-j4a-absence.spec.ts`.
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
  return { ...d, key: 'user.j4a_ecran', version: '1.0.0', projectRoles: [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }] } as MethodDefinition;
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

const approval = (holderAbsence?: MilestoneApprovalView['holderAbsence']): MilestoneApprovalView => ({
  mode: 'reserved',
  role: { key: 'resp_budget', label: 'Responsable du budget', person: 'Marie Martin' },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
  canDecide: true,
  as: 'station',
  reason: null,
  ...(holderAbsence ? { holderAbsence } : {}),
});

/** Rendus de la base `1362d06f`, relevés avec le même montage (sans absence). */
const BASE_ROLES = "<section class=\"card\" aria-labelledby=\"project-roles-title\" data-phases=\"roles\"><h2 id=\"project-roles-title\">Rôles du projet</h2><p class=\"small muted\">Rôles prévus par la méthode ; information seulement : ils ne donnent ni ne retirent aucun droit.</p><div class=\"table-wrap\"><table class=\"table\"><thead><tr><th scope=\"col\">Rôle</th><th scope=\"col\">Dans la méthode</th><th scope=\"col\">Personne</th></tr></thead><tbody><tr data-role=\"resp_budget\"><td>Responsable du budget</td><td class=\"small\"><span class=\"muted\">—</span></td><td><form class=\"inline-form\"><input aria-label=\"Personne du rôle « Responsable du budget »\" maxLength=\"200\" id=\"project-role-resp_budget\" type=\"text\" autoComplete=\"off\" value=\"Marie Martin\"/><span class=\"person-near small\" id=\"project-role-resp_budget-person-near\" role=\"status\"></span><button type=\"submit\" class=\"btn btn-secondary btn-sm\" disabled=\"\">Enregistrer</button></form></td></tr><tr data-role=\"suppleant\"><td>Suppléant</td><td class=\"small\"><span class=\"muted\">—</span></td><td><form class=\"inline-form\"><input aria-label=\"Personne du rôle « Suppléant »\" maxLength=\"200\" id=\"project-role-suppleant\" type=\"text\" autoComplete=\"off\" value=\"\"/><span class=\"person-near small\" id=\"project-role-suppleant-person-near\" role=\"status\"></span><button type=\"submit\" class=\"btn btn-secondary btn-sm\" disabled=\"\">Enregistrer</button></form></td></tr></tbody></table></div></section>";
const BASE_ROLES_READONLY = "<section class=\"card\" aria-labelledby=\"project-roles-title\" data-phases=\"roles\"><h2 id=\"project-roles-title\">Rôles du projet</h2><p class=\"small muted\">Rôles prévus par la méthode ; information seulement : ils ne donnent ni ne retirent aucun droit.</p><p class=\"small muted\" role=\"note\" data-pilot-note=\"true\">Vous n’avez pas le droit d’attribuer les rôles du projet.</p><div class=\"table-wrap\"><table class=\"table\"><thead><tr><th scope=\"col\">Rôle</th><th scope=\"col\">Dans la méthode</th><th scope=\"col\">Personne</th></tr></thead><tbody><tr data-role=\"resp_budget\"><td>Responsable du budget</td><td class=\"small\"><span class=\"muted\">—</span></td><td>Marie Martin</td></tr><tr data-role=\"suppleant\"><td>Suppléant</td><td class=\"small\"><span class=\"muted\">—</span></td><td><span class=\"muted\">non attribué</span></td></tr></tbody></table></div></section>";
const BASE_NOTE = "<div class=\"small\" data-approval=\"reserved\"><p>Approbation de ce point réservée au rôle Responsable du budget (Marie Martin) ; délégataires prévus par la méthode : Suppléant (Luc Petit).</p></div><div class=\"toasts\" aria-live=\"polite\"></div>";

describe('« Rôles du projet » : absence du titulaire', () => {
  it('sans absence : rendu identique à la base, au caractère près (avec et sans droit d’écrire), sauf le bouton nouveau de la ligne attribuée', () => {
    const html = rolesHtml(roles(), allow());
    // Seul ajout : le bouton « Absence du titulaire… » de la ligne attribuée.
    const button = /<button[^>]*data-role-absence="open"[^>]*>Absence du titulaire…<\/button>/;
    expect(html).toMatch(button);
    expect(html.replace(button, '')).toBe(BASE_ROLES);
    expect(rolesHtml(roles(), allow('phases.assignRole'))).toBe(BASE_ROLES_READONLY);
  });

  it('absences listées par état, avec « Retirer » sauf pour la retirée', () => {
    const html = rolesHtml(
      roles([
        abs('a1', '2026-11-02', '2026-11-04', 'past'),
        abs('a2', '2026-12-10', '2026-12-20', 'current'),
        abs('a3', '2027-02-01', '2027-02-03', 'upcoming', { delegates: [] }),
        abs('a4', '2026-12-01', '2026-12-02', 'withdrawn', { withdrawnAt: '2026-11-30T10:00:00.000Z' }),
      ]),
      allow(),
    );
    const t = text(html);
    expect(t).toContain('En vigueur : absence de Marie Martin du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant »)');
    expect(t).toContain('À venir : absence de Marie Martin du 01/02 au 03/02 — aucun délégataire prévu par la méthode pour ce rôle');
    expect(t).toContain('Passée : absence de Marie Martin du 02/11 au 04/11 — délégataire prévu : Luc Petit (« Suppléant »)');
    // État dit une seule fois (relance 1, C8).
    expect(t).toContain('Retirée : absence de Marie Martin du 01/12 au 02/12 — délégataire prévu : Luc Petit (« Suppléant »)');
    expect(t).not.toContain('absence retirée');
    expect(html.match(/data-role-absence-withdraw="a\d"/g)).toEqual(['data-role-absence-withdraw="a1"', 'data-role-absence-withdraw="a2"', 'data-role-absence-withdraw="a3"']);
    expect(html).toContain('aria-label="Retirer l’absence de Marie Martin du 10/12 au 20/12"');
  });

  it('sans droit d’écrire (ou projet archivé) : absences lues, aucun bouton', () => {
    for (const [can, status] of [[allow('phases.assignRole'), 'active'], [allow(), 'archived']] as const) {
      const html = rolesHtml(roles([abs('a2', '2026-12-10', '2026-12-20', 'current')]), can, status);
      expect(text(html)).toContain('En vigueur : absence de Marie Martin du 10/12 au 20/12');
      expect(html).not.toContain('data-role-absence="open"');
      expect(html).not.toContain('data-role-absence-withdraw');
      expect(html).not.toContain('<button');
    }
  });
});

describe('fenêtre « Absence du titulaire »', () => {
  const form = (error: string | null = null) =>
    render(
      createElement(tab.RoleAbsenceDialog, {
        role: roles()[0]!,
        initial: { from: '2026-12-20', to: '2026-12-10' },
        delegates: [{ label: 'Suppléant', person: 'Luc Petit' }],
        initialError: error,
        onSave: async () => undefined,
        onClose: () => undefined,
      }),
    );
  it('deux dates étiquetées, « Enregistrer » et « Annuler » ; délégataires jamais choisis ici', () => {
    const html = form();
    expect(text(html)).toContain('Absence de Marie Martin (rôle « Responsable du budget »)');
    expect(html).toMatch(/<label[^>]*for="role-absence-from"[^>]*>Du</);
    expect(html).toMatch(/<label[^>]*for="role-absence-to"[^>]*>Au</);
    expect(html).toContain('type="date"');
    expect(text(html)).toContain('Enregistrer');
    expect(text(html)).toContain('Annuler');
    expect(text(html)).toContain('Les délégataires sont ceux que la méthode prévoit pour ce rôle');
    // Le relevé envoyé est montré avant l'enregistrement, jamais choisi (D-297) ; aucun mot technique (C8).
    expect(text(html)).toContain('Délégataire prévu : Luc Petit (« Suppléant »).');
    expect(text(html)).not.toMatch(/relev|relu|AAAA/);
    expect(html).not.toContain('<select');
  });
  it('refus dit dans la fenêtre, sans la fermer (règle unique du noyau)', () => {
    expect(tab.roleAbsenceFormError('2026-12-20', '2026-12-10')).toBe('La date de début (20/12/2026) est après la date de fin (10/12/2026).');
    expect(tab.roleAbsenceFormError('2026-12-10', '2026-12-20')).toBeNull();
    const html = form('La date de début (20/12/2026) est après la date de fin (10/12/2026).');
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain('La date de début (20/12/2026) est après la date de fin (10/12/2026).');
  });
});

describe('note d’approbation pendant l’absence du titulaire', () => {
  it('sans absence : identique à la base, au caractère près', () => {
    expect(render(createElement(ApprovalNote, { approval: approval(), what: 'de ce point', refusalOpen: true, canDecideRight: true }))).toBe(BASE_NOTE);
  });
  it('pendant l’absence : qui peut décider à sa place', () => {
    const html = render(
      createElement(ApprovalNote, {
        approval: approval({ id: 'a2', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] }),
        what: 'de ce point',
        refusalOpen: true,
        canDecideRight: true,
      }),
    );
    expect(html).toContain('data-approval="holder-absence"');
    expect(text(html)).toContain('Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place.');
    expect(text(html)).not.toContain('Depuis la déclaration');
  });
  it('une seule source (C5) : le Suppléant a changé depuis la déclaration — la note cite Luc, relevé, et dit le changement', () => {
    const a = { ...approval({ id: 'a2', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] }) };
    a.delegates = [{ key: 'suppleant', label: 'Suppléant', person: 'Paul Durand' }];
    const t = text(render(createElement(ApprovalNote, { approval: a, what: 'de ce point', refusalOpen: true, canDecideRight: true })));
    expect(t).toContain('délégataires prévus par la méthode : Suppléant (Luc Petit)');
    expect(t).not.toContain('Suppléant (Paul Durand)');
    expect(t).toContain('Luc Petit peut décider à sa place. Depuis la déclaration de l’absence, le rôle « Suppléant » est tenu par Paul Durand.');
  });
  it('point sans délégataire, alors qu’un autre jalon du même rôle en prévoit : la phrase parle du jalon (C5)', () => {
    const a = { ...approval({ id: 'a2', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [] }), delegates: [] };
    const t = text(render(createElement(ApprovalNote, { approval: a, what: 'de ce point', refusalOpen: true, canDecideRight: true })));
    expect(t).toContain('la méthode ne prévoit aucun délégataire pour ce jalon.');
    expect(t).not.toContain('pour ce rôle');
  });
});

describe('libellés lisibles de la clé d’une absence (C6)', () => {
  const key = 'absences.resp_budget.0190d8c4-0000-7000-8000-000000000000';
  it('carte de conflit : jamais l’identifiant brut', async () => {
    const { conflictMessage } = await import('../../src/renderer/features/sync/ConflictsSection');
    const m = conflictMessage({ message: `Conflit : ${key} modifié aussi sur un autre poste depuis votre lecture ; rien n’est appliqué au point.`, fields: [{ key, mine: null, theirs: null }] as never });
    expect(m).toContain('absence du titulaire du rôle « resp_budget »');
    expect(m).not.toContain('0190d8c4');
  });
  it('Journal : « Absence du titulaire du rôle « Responsable du budget » », la valeur dit les dates', async () => {
    const { changeLabel, changeValue } = await import('../../src/renderer/features/history/journal-labels');
    const ev = { action: 'role_assigned' } as never;
    expect(changeLabel(ev, key, { definition: def })).toBe('Absence du titulaire du rôle « Responsable du budget »');
    expect(changeLabel(ev, key, null)).toBe('Absence du titulaire d’un rôle du projet');
    const v = 'du 10/12/2026 au 20/12/2026, Marie Martin ; délégataire prévu : Luc Petit (« Suppléant »)';
    expect(changeValue(ev, key, v, { definition: def })).toBe(v);
  });
});
