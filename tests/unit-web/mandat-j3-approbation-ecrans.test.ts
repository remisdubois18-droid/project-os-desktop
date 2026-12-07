/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-4, EXT-A-6) : écrans de l'approbation réservée, rendu réel par `react-dom/server`.
 * - Studio : le choix « Approbation … » et les cases « Délégataires prévus » n'apparaissent qu'avec un décideur choisi ; sans droit
 *   d'écrire, du texte seul.
 * - Projet : avec une approbation réservée à un autre compte (`canDecide` faux), seul « Refusé » est proposé pour la sortie et le point,
 *   la clôture n'est pas proposée, et la raison du noyau s'affiche ; Olga (sans droit) n'a aucun bouton, seulement la note.
 * - Menu du tableau : la fenêtre de clôture dit la raison, pas `CLOSE_BLOCKED_NOTE`.
 * Le geste complet dans l'application assemblée : `tests/e2e/mandat-j3-go-mep.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MilestoneApprovalView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

type Rights = ((m: string) => boolean) | null;
let rights: Rights = null;
let overview: unknown = null;
let closure: unknown = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return { data: rights ? { can: rights } : undefined, error: null, loading: rights === null, reload: () => undefined };
    if (src.includes('phases.overview')) return q(overview);
    if (src.includes('closureOverview')) return q(closure);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { PhasesTab, DecisionDialog, exitKinds, pointKinds } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel, CLOSE_BLOCKED_NOTE, closureBlockedNote, closureKinds } = await import('../../src/renderer/features/projects/ClosurePanel');
const { ClosureEntryDialogs } = await import('../../src/renderer/features/projects/views/KanbanBoardMenu');
const { StepPanel } = await import('../../src/renderer/features/studio/StepPanel');
const { PhasesEditor } = await import('../../src/renderer/features/studio/ViewsPhasesEditor');

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();
const allow = (...denied: string[]): Rights => (m) => !denied.includes(m);

const REASON = 'L’approbation de ce jalon est réservée à Marie Martin (rôle « Sponsor ») ou à un délégataire prévu par la méthode : Luc Petit (rôle « Suppléant »).';
const approval = (canDecide: boolean, as: MilestoneApprovalView['as'] = canDecide ? 'holder' : null): MilestoneApprovalView => ({
  mode: 'reserved',
  role: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
  canDecide,
  as,
  ...(as === 'delegate' ? { delegateRole: { key: 'suppleant', label: 'Suppléant' } } : {}),
  reason: canDecide ? null : REASON,
});

/* ------------------------------------------------------------------------------------------------------------------- Studio */

function methode(patch: Record<string, unknown> = {}): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.j3_ecran',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [
      { key: 'sponsor', label: 'Sponsor' },
      { key: 'suppleant', label: 'Suppléant' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0
        ? {
            ...p,
            exit: { ...p.exit!, deciderRole: 'sponsor', ...(patch.exit as object) },
            points: [
              { id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', checks: [], ...(patch.point as object) },
              { id: 'pt_libre', label: 'Point libre', level: 'info', checks: [] },
            ],
          }
        : p,
    ),
  } as MethodDefinition;
}
const noop = () => undefined;
const first = phasesMethod.phases[0]!.key;
const panel = (def: MethodDefinition, canEdit: boolean, onChangeDef?: (d: MethodDefinition) => void) =>
  renderToStaticMarkup(createElement(StepPanel, { def, stepKey: first, canEdit, onRename: noop, onOpenSettings: noop, ...(onChangeDef ? { onChangeDef } : {}) }));
/** Le bloc « Décideurs attendus » seul : de son marqueur au titre « Réunions » qui le suit dans le panneau. */
const block = (html: string) => {
  const start = html.indexOf('data-step-deciders');
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf('<h3>Réunions', start);
  return html.slice(start, end < 0 ? undefined : end);
};

describe('Studio : approbation du jalon et délégataires prévus', () => {
  it('panneau de l’étape : le choix seulement pour le point qui a un décideur ; cases des délégataires seulement en mode réservé', () => {
    let html = block(panel(methode(), true, noop));
    expect(text(html)).toContain('Approbation du point « Go MEP »');
    expect(text(html)).not.toContain('Approbation du point « Point libre »');
    expect(html).toContain('id="studio-phases-0-points-0-approval"');
    expect(html).not.toContain('Délégataires prévus');
    // Phrase d'information d'avant tant qu'aucun jalon n'est réservé.
    expect(text(html)).toContain('Information seulement : le rôle décideur est rappelé');
    html = block(panel(methode({ point: { approval: 'reserved', delegateRoles: ['suppleant'] } }), true, noop));
    expect(text(html)).toContain('Délégataires prévus du point « Go MEP »');
    expect(html).toContain('id="studio-phases-0-points-0-delegateRoles"');
    expect(html).toMatch(/id="studio-phases-0-points-0-approval" name="[^"]*" checked=""/);
    expect(text(html)).not.toContain('Information seulement');
    expect(text(html)).toContain('seul le compte de la personne qui tient ce rôle');
  });

  it('sans droit d’écrire : du texte seul, aucun choix', () => {
    const html = block(panel(methode({ point: { approval: 'reserved', delegateRoles: ['suppleant'] } }), false));
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<select');
    expect(text(html)).toContain('Rôle décideur du point « Go MEP » : Sponsor — approbation réservée au rôle ; délégataires prévus : Suppléant');
    expect(text(html)).toContain('Rôle décideur du point « Point libre » : aucun');
  });

  it('onglet Étapes : le choix de la sortie suit le décideur choisi, au chemin du contrat', () => {
    const avec = renderToStaticMarkup(createElement(PhasesEditor, { def: methode({ exit: { approval: 'reserved' } }), onChange: noop }));
    expect(text(avec)).toContain('Approbation du jalon de l’étape 1');
    expect(avec).toMatch(/id="studio-phases-0-exit-approval" name="[^"]*" checked=""/);
    expect(text(avec)).toContain('Délégataires prévus du jalon de l’étape 1');
    const d = methode();
    const { deciderRole: _d, ...exit } = d.phases[0]!.exit!;
    const sans = renderToStaticMarkup(createElement(PhasesEditor, { def: { ...d, phases: [{ ...d.phases[0]!, exit }, ...d.phases.slice(1)] }, onChange: noop }));
    expect(text(sans)).not.toContain('Approbation du jalon de l’étape 1');
  });
});

/* ------------------------------------------------------------------------------------------------------------------- Projet */

const project = { id: 'p1', name: 'Mise en production', status: 'active', rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' };
const ctx = { project, method: { definition: phasesMethod }, items: [], openItem: () => undefined, openTab: () => undefined, showTab: () => undefined } as never;
const phaseOverview = (a: MilestoneApprovalView | undefined) => ({
  phases: phasesMethod.phases.map((p, i) => ({ key: p.key, label: p.label, status: i === 0 ? 'active' : 'pending', enteredAt: null, exitedAt: null, plannedEnd: null })),
  current: first,
  milestoneLabel: 'Validation du cadrage',
  checks: [],
  canApprove: true,
  derogable: true,
  decisions: [],
  roles: [
    { key: 'sponsor', label: 'Sponsor', description: null, person: 'Marie Martin', accountId: 'm', inMethod: true, phases: [] },
    { key: 'suppleant', label: 'Suppléant', description: null, person: 'Luc Petit', accountId: 'l', inMethod: true, phases: [] },
  ],
  points: [{ key: 'pt_go', label: 'Go MEP', description: null, level: 'required', derogable: true, state: 'undecided', decidedBy: null, decidedAt: null, checks: [], canApprove: false, ...(a ? { approval: a } : {}) }],
  missingPoints: [],
  ...(a ? { approval: a } : {}),
});

describe('Étapes et jalons : approbation réservée à un autre compte', () => {
  it('genres proposés : seul « Refusé » (sortie et point) ; la fenêtre n’offre que ce choix', () => {
    const o = phaseOverview(approval(false));
    expect(exitKinds(o as never)).toEqual(['rejected']);
    expect(pointKinds(o.points[0] as never)).toEqual(['rejected']);
    // Titulaire : comme avant (validation, ou exception si les prérequis manquent).
    expect(exitKinds(phaseOverview(approval(true)) as never)).toEqual(['approved', 'approved_with_reserves', 'rejected']);
    expect(pointKinds(phaseOverview(approval(true)).points[0] as never)).toEqual(['rejected', 'derogation']);
    const dialog = render(createElement(DecisionDialog, { title: 'Jalon', kinds: exitKinds(o as never), onSubmit: async () => undefined, onClose: noop }));
    expect(text(dialog)).toContain('Refusé');
    expect(text(dialog)).not.toMatch(/Validé|exception justifiée/);
  });

  it('Paul (droit de décider, pas désigné) : la raison du noyau s’affiche pour la sortie et le point ; « Décider le jalon… » reste pour le refus', () => {
    rights = allow();
    overview = phaseOverview(approval(false));
    const html = render(createElement(PhasesTab, { ctx }));
    const t = text(html);
    expect(t).toContain('Approbation du jalon réservée au rôle Sponsor (Marie Martin) ; délégataires prévus par la méthode : Suppléant (Luc Petit).');
    expect(t).toContain(`${REASON} Vous pouvez seulement enregistrer un refus.`);
    expect(html.match(/data-approval="reason"/g)).toHaveLength(2);
    expect(t).toContain('Décider le jalon…');
    expect(t).not.toContain('une décision prise par une autre personne reste possible');
  });

  it('Olga (sans droit) : aucun bouton, la note seulement ; ni raison ni choix', () => {
    rights = allow('phases.decide');
    overview = phaseOverview(approval(false));
    const html = render(createElement(PhasesTab, { ctx }));
    expect(text(html)).not.toContain('Décider le jalon…');
    expect(text(html)).not.toContain('Décider le point');
    expect(html).toContain('data-pilot-note');
    expect(html).not.toContain('data-approval="reason"');
  });

  it('délégataire : le motif est annoncé obligatoire ; jalon indicatif : texte d’avant', () => {
    rights = allow();
    overview = phaseOverview(approval(true, 'delegate'));
    expect(text(render(createElement(PhasesTab, { ctx })))).toContain('Vous décidez par délégation (rôle « Suppléant ») : le motif est obligatoire.');
    overview = phaseOverview(undefined);
    const html = render(createElement(PhasesTab, { ctx }));
    expect(html).not.toContain('data-approval');
  });
});

describe('Clôture : approbation réservée à un autre compte', () => {
  const closureOverview = (a: MilestoneApprovalView | undefined, canClose = true) => ({
    status: 'active',
    phasesComplete: true,
    checks: [],
    canClose,
    derogable: false,
    decisions: [],
    decider: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' },
    ...(a ? { approval: a } : {}),
  });

  it('aucun genre proposé ; le bouton est grisé avec la raison du noyau, pas la phrase des prérequis', () => {
    expect(closureKinds(closureOverview(approval(false)) as never)).toEqual([]);
    expect(closureKinds(closureOverview(approval(true)) as never)).toEqual(['approved', 'approved_with_reserves']);
    expect(closureBlockedNote(closureOverview(approval(false)) as never)).toBe(REASON);
    expect(closureBlockedNote(closureOverview(undefined, false) as never)).toBe(CLOSE_BLOCKED_NOTE);
    rights = allow();
    closure = closureOverview(approval(false));
    const html = render(createElement(ClosurePanel, { ctx, project: project as never }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Clôturer le projet…<\/button>/);
    expect(text(html)).toContain(REASON);
    expect(text(html)).not.toContain(CLOSE_BLOCKED_NOTE);
    expect(text(html)).toContain('Approbation de la clôture réservée au rôle Sponsor (Marie Martin)');
    expect(text(html)).not.toContain('une clôture décidée par une autre personne reste possible');
  });

  it('Olga (sans droit de clôturer) : aucun bouton, la note seulement', () => {
    rights = allow('projects.close');
    closure = closureOverview(approval(false));
    const html = render(createElement(ClosurePanel, { ctx, project: project as never }));
    expect(text(html)).not.toContain('Clôturer le projet…');
    expect(text(html)).toContain('vous n’avez pas le droit de clôturer le projet');
  });

  it('menu du tableau : la fenêtre dit la raison, pas `CLOSE_BLOCKED_NOTE` ; sans approbation réservée, la phrase d’avant', () => {
    const entry = (o: unknown) => ({ shown: { kind: 'close' as const, overview: o as never }, start: noop, close: noop });
    let html = render(createElement(ClosureEntryDialogs, { ctx, entry: entry(closureOverview(approval(false))) }));
    expect(text(html)).toContain(REASON);
    expect(text(html)).not.toContain(CLOSE_BLOCKED_NOTE);
    html = render(createElement(ClosureEntryDialogs, { ctx, entry: entry(closureOverview(undefined, false)) }));
    expect(text(html)).toContain(CLOSE_BLOCKED_NOTE);
  });
});
