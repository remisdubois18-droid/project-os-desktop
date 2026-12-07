/**
 * Mandat D-288, tranche j3b (EXT-A-5 ; D-290 Q19) : « Préparer la demande de décision… », écrans. Rendu réel par `react-dom/server`
 * et appels simulés du client :
 * - la lecture des documents n'appelle que `documents.get`, la copie que `communications.copy` ; aucune écriture, aucun envoi ;
 * - une version illisible (lecture refusée) n'est jamais nommée ;
 * - si la copie échoue (presse-papiers indisponible), l'erreur s'affiche et le texte reste affiché, sélectionnable ;
 * - sans personne nommée au rôle décideur, le bouton est remplacé par la consigne « Nommez le décideur dans « Rôles du projet » » ;
 * - le bouton apparaît sous le jalon, sur le point qui a un décideur et à la clôture.
 * Le geste complet dans l'application assemblée : `tests/e2e/mandat-j3b-demande-decision.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item, MilestoneApprovalView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import dialogSource from '../../src/renderer/features/projects/DecisionRequestDialog.tsx?raw';

const calls: string[] = [];
let copyFails = false;
const denied = new Set<string>();

vi.mock('../../src/renderer/api/client', async () => {
  const real = await vi.importActual<typeof import('../../src/renderer/api/client')>('../../src/renderer/api/client');
  return (await import('../helpers/client-pin-mock')).withPinned({
    ...real,
    call: async (method: string, params: Record<string, unknown>) => {
      calls.push(method);
      if (method === 'documents.get') {
        if (denied.has(params.documentId as string)) throw Object.assign(new Error('Accès refusé'), { code: 'FORBIDDEN' });
        return { currentVersion: 2, lastValidatedVersion: 1, versions: [{}, {}] };
      }
      if (method === 'communications.copy') {
        if (copyFails) throw Object.assign(new Error('Presse-papiers indisponible sur ce poste.'), { code: 'UNSUPPORTED' });
        return { copied: true, withHtml: false };
      }
      throw new Error(`appel inattendu : ${method}`);
    },
  });
});

let overview: unknown = null;
let closure: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return { data: { can: () => true }, error: null, loading: false, reload: () => undefined };
    if (src.includes('closureOverview')) return q(closure);
    if (src.includes('phases.overview')) return q(overview);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { PhasesTab } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel } = await import('../../src/renderer/features/projects/ClosurePanel');
const { DecisionRequestView, copyDecisionRequest, readDecisionDocuments, missingTexts, NAME_DECIDER_NOTE } = await import('../../src/renderer/features/projects/DecisionRequestDialog');
const { milestoneDecisionRequest } = await import('../../src/core/communications');
const { interpretMethod } = await import('../../src/core/domain/method-reader');

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition;
  return {
    ...d,
    key: 'user.j3b',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [
      { key: 'sponsor', label: 'Sponsor' },
      { key: 'suppleant', label: 'Suppléant' },
    ],
    workflows: [...d.workflows, { key: 'pv', label: 'PV', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] }],
    objectTypes: [...d.objectTypes, { key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] }],
    deliverables: [
      { id: 'doc_pv', label: 'PV de recette', phase: d.phases[0]!.key, typeKey: 'pv', obligation: 'required', point: 'pt_go', evidence: { level: 'visa', visaRoles: ['sponsor'] } },
      { id: 'doc_secret', label: 'Dossier secret', phase: d.phases[0]!.key, typeKey: 'pv', obligation: 'optional', point: 'pt_go' },
    ],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...p.exit!, deciderRole: 'sponsor' }, points: [{ id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }] } : p)),
  } as MethodDefinition;
}
const def = methode();
const first = def.phases[0]!;
const item = (id: string, ref: string, methodElement: string): Item => ({ id, ref, title: ref, typeKey: 'pv', state: 'valide', methodElement, phase: first.key, fields: {}, rev: 1, deletedAt: null }) as unknown as Item;
const items = [item('i-pv', 'PV-1', 'doc_pv'), item('i-secret', 'PV-2', 'doc_secret')];
const approval = (person: string | null): MilestoneApprovalView => ({
  mode: 'reserved',
  role: { key: 'sponsor', label: 'Sponsor', person },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
  canDecide: true,
  as: 'holder',
  reason: null,
});
const ctx = (project: Record<string, unknown> = {}) =>
  ({ project: { id: 'p1', name: 'Mise en production', code: null, status: 'active', rev: 1, currentPhase: first.key, ...project }, method: { definition: def, model: interpretMethod(def) }, items, openItem: () => undefined }) as never;
const sponsor = (person: string | null) => ({ key: 'sponsor', label: 'Sponsor', person, accountId: null, inMethod: true, phases: [] });
const phaseOverview = (person: string | null) => ({
  phases: [{ key: first.key, label: first.label, status: 'active', plannedEnd: null }],
  current: first.key,
  milestoneLabel: 'Go / No go',
  checks: [{ message: 'Documents obligatoires fournis', ok: false, detail: '0 sur 1 fourni. Manquant : « PV de recette ».', failing: [] }],
  canApprove: false,
  derogable: false,
  decisions: [],
  roles: [sponsor(person), { key: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null, inMethod: true, phases: [] }],
  points: [{ key: 'pt_go', label: 'Go MEP', description: null, level: 'info', derogable: false, state: 'undecided', decidedBy: null, decidedAt: null, checks: [], canApprove: true, approval: approval(person) }],
  missingPoints: [],
});

describe('j3b — lecture seule : documents.get et communications.copy, rien d’autre', () => {
  it('documents du point : versions lues par documents.get ; document illisible marqué, jamais nommé ; copie : communications.copy', async () => {
    calls.length = 0;
    denied.clear();
    denied.add('i-secret');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items }, undefined, { phaseKey: first.key, at: { kind: 'point', phaseKey: first.key, pointId: 'pt_go' } }, () => 'Sponsor');
    expect(docs).toEqual([
      { label: 'PV de recette', evidence: 'Visas nominatifs (Sponsor) sur la version courante', carrier: { ref: 'PV-1', currentVersion: 2, validatedVersion: 1 }, itemId: 'i-pv' },
      { label: 'Dossier secret', evidence: 'Déclaration simple', carrier: null, itemId: null, unreadable: true },
    ]);
    const r = milestoneDecisionRequest(
      { project: 'Mise en production', date: '07/12/2026', author: 'Claire', milestone: { kind: 'point', phaseLabel: first.label, label: 'Go MEP' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: docs, missing: [] },
      'mail',
    )!;
    expect(r.text).toContain('PV-1 « PV de recette » : version 2 à transmettre (version validée : 1)');
    expect(r.text).not.toContain('Dossier secret');
    expect(r.text).not.toContain('PV-2');
    copyFails = false;
    expect(await copyDecisionRequest('p1', r)).toEqual({ ok: true, withHtml: false });
    expect(calls).toEqual(['documents.get', 'documents.get', 'communications.copy']);
  });

  it('le code de la fenêtre n’appelle ni phases.*, ni l’envoi de courriel, ni un connecteur ; il n’écrit rien', () => {
    const code = dialogSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const methods = [...code.matchAll(/call\(\s*'([^']+)'/g)].map((m) => m[1]);
    expect(methods.sort()).toEqual(['communications.copy', 'documents.get']);
    for (const w of ['phases.', 'mailsend', 'connectors.', 'history', 'items.update', 'items.create']) expect(code, w).not.toContain(w);
  });
});

describe('j3b — porteur cité : le même que l’écran « Documents à fournir »', () => {
  it('plusieurs porteurs : le porteur « fait » est cité, pas le brouillon recréé ; élément sans fichier géré : cité sans version, sans lecture', async () => {
    calls.length = 0;
    denied.clear();
    const brouillon = { ...item('i-pv2', 'PV-3', 'doc_pv'), state: 'brouillon' } as Item;
    const defNote = { ...def, objectTypes: [...def.objectTypes, { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], workflow: 'pv', fields: [] }], deliverables: [def.deliverables![0]!, { id: 'doc_note', label: 'Note', phase: first.key, typeKey: 'note', obligation: 'optional', point: 'pt_go' }] } as MethodDefinition;
    const note = { ...item('i-note', 'N-1', 'doc_note'), typeKey: 'note' } as Item;
    const docs = await readDecisionDocuments({ method: { definition: defNote } as never, items: [brouillon, items[0]!, note] }, undefined, { phaseKey: first.key, at: { kind: 'point', phaseKey: first.key, pointId: 'pt_go' } }, () => 'Sponsor');
    expect(docs.map((d) => [d.label, d.carrier?.ref ?? null, d.unreadable ?? false])).toEqual([
      ['PV de recette', 'PV-1', false],
      ['Note', 'N-1', false],
    ]);
    expect(docs[1]!.carrier).toEqual({ ref: 'N-1', currentVersion: null, validatedVersion: null, managed: false });
    expect(calls).toEqual(['documents.get']);
  });

  it('point déjà validé : plus de bouton sur ce point ; refusé : le bouton reste', () => {
    const o = phaseOverview('Marie Martin');
    o.points[0]!.state = 'approved';
    overview = o;
    let html = render(createElement(PhasesTab, { ctx: ctx() }));
    expect(html).not.toContain('Préparer la demande de décision du point');
    expect(html).toContain('Préparer la demande de décision du jalon');
    o.points[0]!.state = 'refused';
    html = render(createElement(PhasesTab, { ctx: ctx() }));
    expect(html).toContain('Préparer la demande de décision du point « Go MEP »…');
  });
});

describe('j3b — copie en échec : le texte reste affiché', () => {
  it('presse-papiers indisponible : erreur affichée, objet et corps toujours là, sélectionnables', async () => {
    copyFails = true;
    const r = milestoneDecisionRequest(
      { project: 'Mise en production', date: '07/12/2026', author: 'Claire', milestone: { kind: 'exit', phaseLabel: first.label, label: 'Go / No go' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: [], missing: [] },
      'mail',
    )!;
    const res = await copyDecisionRequest('p1', r);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.message).toBe('Presse-papiers indisponible sur ce poste.');
    const html = renderToStaticMarkup(
      createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: r, format: 'mail', onFormat: () => undefined, onCopy: () => undefined, copying: false, error: res.error, documents: [], onOpenDocument: () => undefined }),
    );
    expect(text(html)).toContain('Presse-papiers indisponible sur ce poste.');
    expect(text(html)).toContain('Objet : Mise en production — Décision attendue : Go / No go');
    expect(text(html)).toContain('Bonjour Marie Martin,');
    expect(html).toContain('user-select:text');
    expect(text(html)).toContain('Project OS ne connaît que son nom : choisissez son adresse dans votre messagerie.');
    expect(html).not.toContain('(s)');
  });
});

describe('j3b — bouton sous le jalon, sur le point, à la clôture ; consigne sans décideur nommé', () => {
  it('décideur nommé : bouton « Préparer la demande de décision… » sur le point et sous le jalon, et à la clôture', () => {
    overview = phaseOverview('Marie Martin');
    const html = render(createElement(PhasesTab, { ctx: ctx() }));
    expect(html.match(/>Préparer la demande de décision…</g)).toHaveLength(2);
    expect(html).toContain('aria-label="Préparer la demande de décision du point « Go MEP »…"');
    expect(html).toContain('aria-label="Préparer la demande de décision du jalon « Go / No go »…"');
    expect(text(html)).not.toContain(NAME_DECIDER_NOTE);
    closure = { status: 'active', phasesComplete: true, checks: [], canClose: true, derogable: false, decisions: [], decider: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' } };
    const c = render(createElement(ClosurePanel, { ctx: ctx(), project: { id: 'p1', status: 'active', rev: 1 } as never }));
    expect(c).toContain('aria-label="Préparer la demande de décision de la clôture…"');
  });

  it('rôle non nommé : la consigne remplace le bouton (jamais le libellé du rôle comme destinataire)', () => {
    overview = phaseOverview(null);
    const html = render(createElement(PhasesTab, { ctx: ctx() }));
    expect(html).not.toContain('Préparer la demande de décision…');
    expect(text(html)).toContain('Nommez le décideur dans « Rôles du projet » (rôle « Sponsor ») pour préparer la demande de décision.');
    closure = { status: 'active', phasesComplete: true, checks: [], canClose: true, derogable: false, decisions: [], decider: { key: 'sponsor', label: 'Sponsor', person: null } };
    const c = render(createElement(ClosurePanel, { ctx: ctx(), project: { id: 'p1', status: 'active', rev: 1 } as never }));
    expect(c).not.toContain('Préparer la demande de décision');
    expect(text(c)).toContain(NAME_DECIDER_NOTE);
  });

  it('ce qui manque : prérequis non remplis (texte du noyau) et points obligatoires non décidés', () => {
    expect(
      missingTexts({
        checks: [
          { message: 'A', ok: true, detail: 'ok', failing: [] },
          { message: 'Documents obligatoires fournis', ok: false, detail: '0 sur 1 fourni.', failing: [] },
        ],
        missingPoints: [{ label: 'Go MEP' }],
      }),
    ).toEqual(['Documents obligatoires fournis : 0 sur 1 fourni.', 'Points obligatoires à décider avant le passage : « Go MEP ».']);
  });
});
