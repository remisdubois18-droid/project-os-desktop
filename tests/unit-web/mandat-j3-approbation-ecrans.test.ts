/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-4, EXT-A-6) : écrans de l'approbation réservée, rendu réel par `react-dom/server`.
 * - Studio : le choix « Approbation … » et les cases « Délégataires prévus » n'apparaissent qu'avec un décideur choisi.
 * - Projet : l'écran dit le rôle décideur et les délégataires prévus ; la personne du poste décide comme pour un jalon indicatif.
 * Le geste complet dans l'application assemblée : `tests/e2e/mandat-j3-go-mep.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MilestoneApprovalView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

let overview: unknown = null;
let closure: unknown = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('phases.overview')) return q(overview);
    if (src.includes('closureOverview')) return q(closure);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { PhasesTab } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel, CLOSE_BLOCKED_NOTE } = await import('../../src/renderer/features/projects/ClosurePanel');
const { ClosureEntryDialogs } = await import('../../src/renderer/features/projects/views/KanbanBoardMenu');
const { StepPanel } = await import('../../src/renderer/features/studio/StepPanel');
const { PhasesEditor } = await import('../../src/renderer/features/studio/ViewsPhasesEditor');

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();

const approval: MilestoneApprovalView = {
  mode: 'reserved',
  role: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
};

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
const panel = (def: MethodDefinition, onChangeDef: (d: MethodDefinition) => void) =>
  renderToStaticMarkup(createElement(StepPanel, { def, stepKey: first, onRename: noop, onOpenSettings: noop, onSave: async () => true, onChangeDef }));
/** Le bloc « Décideurs attendus » seul : de son marqueur au titre « Réunions » qui le suit dans le panneau. */
const block = (html: string) => {
  const start = html.indexOf('data-step-deciders');
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf('<h3>Réunions', start);
  return html.slice(start, end < 0 ? undefined : end);
};

describe('Studio : approbation du jalon et délégataires prévus', () => {
  it('panneau de l’étape : le choix seulement pour le point qui a un décideur ; cases des délégataires seulement en mode réservé', () => {
    let html = block(panel(methode(), noop));
    expect(text(html)).toContain('Approbation du point « Go MEP »');
    expect(text(html)).not.toContain('Approbation du point « Point libre »');
    expect(html).toContain('id="studio-phases-0-points-0-approval"');
    expect(html).not.toContain('Délégataires prévus');
    // Phrase d'information d'avant tant qu'aucun jalon n'est réservé.
    expect(text(html)).toContain('Information seulement : le rôle décideur est rappelé');
    html = block(panel(methode({ point: { approval: 'reserved', delegateRoles: ['suppleant'] } }), noop));
    expect(text(html)).toContain('Délégataires prévus du point « Go MEP »');
    expect(html).toContain('id="studio-phases-0-points-0-delegateRoles"');
    expect(html).toMatch(/id="studio-phases-0-points-0-approval" name="[^"]*" checked=""/);
    expect(text(html)).not.toContain('Information seulement');
    expect(text(html)).toContain('Une décision prise par une autre personne est notée dans l’historique.');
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

describe('Approbation réservée, vue du projet', () => {
  it('étapes et jalons : rôle décideur et délégataires dits pour la sortie et le point ; jalon indicatif : aucune note', () => {
    overview = phaseOverview(approval);
    const html = render(createElement(PhasesTab, { ctx }));
    const t = text(html);
    expect(t).toContain('Approbation du jalon réservée au rôle Sponsor (Marie Martin) ; délégataires prévus par la méthode : Suppléant (Luc Petit).');
    expect(html.match(/data-approval="reserved"/g)).toHaveLength(2);
    expect(t).toContain('Décider le jalon…');
    expect(t).not.toContain('une décision prise par une autre personne reste possible');
    overview = phaseOverview(undefined);
    expect(render(createElement(PhasesTab, { ctx }))).not.toContain('data-approval');
  });

  const closureOverview = (canClose: boolean) => ({
    status: 'active',
    phasesComplete: true,
    checks: [],
    canClose,
    derogable: false,
    decisions: [],
    decider: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' },
    approval,
  });

  it('clôture : note du rôle décideur, bouton actif ; prérequis manquants : bouton grisé avec leur phrase', () => {
    closure = closureOverview(true);
    let html = render(createElement(ClosurePanel, { ctx, project: project as never }));
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Clôturer le projet…<\/button>/);
    expect(text(html)).toContain('Approbation de la clôture réservée au rôle Sponsor (Marie Martin)');
    expect(text(html)).not.toContain('une clôture décidée par une autre personne reste possible');
    closure = closureOverview(false);
    html = render(createElement(ClosurePanel, { ctx, project: project as never }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Clôturer le projet…<\/button>/);
    expect(text(html)).toContain(CLOSE_BLOCKED_NOTE);
  });

  it('menu du tableau : clôture impossible, même phrase que la fiche', () => {
    const entry = { shown: { kind: 'close' as const, overview: closureOverview(false) as never }, start: noop, close: noop };
    expect(text(render(createElement(ClosureEntryDialogs, { ctx, entry })))).toContain(CLOSE_BLOCKED_NOTE);
  });
});

describe('Blocage strict du décideur (D-770)', () => {
  const button = (html: string, name: string) => html.match(new RegExp(`<button[^>]*>${name}[^<]*</button>`))![0];
  const strict = (more: object) => ({ ...approval, strict: { deciders: ['Marie Martin'], mine: false, receive: false, refusal: null, ...more } });
  it('refusé : boutons grisés et raison dite ; décision reçue : bouton offert et phrase', () => {
    overview = phaseOverview(strict({ refusal: 'Cette décision revient à Marie Martin (rôle « Sponsor »).' }));
    let html = render(createElement(PhasesTab, { ctx }));
    expect(text(html)).toContain('Cette décision revient à Marie Martin');
    expect(button(html, 'Décider le jalon…')).toContain('disabled');
    expect(button(html, 'Décider le point')).toContain('disabled');
    overview = phaseOverview(strict({ receive: true }));
    html = render(createElement(PhasesTab, { ctx }));
    expect(text(html)).toContain('Seule la décision de Marie Martin compte.');
    expect(button(html, 'Décider le jalon…')).not.toContain('disabled');
  });
  it('Studio : troisième choix de l’approbation, coché quand la méthode le porte', () => {
    const html = block(panel(methode({ point: { approval: 'reserved', strict: true } }), noop));
    expect(html).toMatch(/id="studio-phases-0-points-0-strict"[^>]* checked=""/);
    expect(html).not.toMatch(/id="studio-phases-0-points-0-approval"[^>]* checked/);
    expect(text(html)).toContain('la décision d’une autre personne est notée ou refusée');
  });
});
