/**
 * Mandat D-288, tranche j3b (EXT-A-5 ; D-290 Q19) : « Préparer la demande de décision… », écrans. Rendu réel par `react-dom/server`
 * et appels simulés du client :
 * - la lecture des documents n'appelle que `documents.get` (et `docReview.list` pour un document à visas : les lectures de « Documents à
 *   fournir », v4-suites D), la copie que `communications.copy` ; aucune écriture, aucun envoi ;
 * - v4-suites D (CH-12) : le porteur cité est celui de « Documents à fournir » (faits des pièces et des visas, rôles du projet) ;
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
import closureSource from '../../src/renderer/features/projects/ClosurePanel.tsx?raw';
import phasesSource from '../../src/renderer/features/projects/PhasesTab.tsx?raw';
import personSource from '../../src/renderer/features/projects/views/use-current-person.ts?raw';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';

const calls: string[] = [];
let copyFails = false;
const denied = new Set<string>();
const broken = new Set<string>();
const damaged = new Set<string>();
/** v4-suites D : fiche et circuits de visa propres à un porteur (sinon la fiche commune ci-dessous, aucun circuit). */
const details = new Map<string, unknown>();
const circuits = new Map<string, unknown[]>();

vi.mock('../../src/renderer/api/client', async () => {
  const real = await vi.importActual<typeof import('../../src/renderer/api/client')>('../../src/renderer/api/client');
  return (await import('../helpers/client-pin-mock')).withPinned({
    ...real,
    call: async (method: string, params: Record<string, unknown>) => {
      calls.push(method);
      if (method === 'documents.get') {
        const id = params.documentId as string;
        if (denied.has(id)) throw new real.ApiError('FORBIDDEN', 'Accès refusé');
        if (broken.has(id)) throw new Error('Base occupée');
        if (details.has(id)) return details.get(id);
        return { currentVersion: 2, lastValidatedVersion: 1, versions: [{ version: 1, intact: true, fileName: 'PV.docx' }, { version: 2, intact: !damaged.has(id), fileName: 'PV v2.xlsx' }] };
      }
      if (method === 'docReview.list') return { circuits: circuits.get(params.documentId as string) ?? [] };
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
const { ClosurePanel, closureRequestTarget, PHASES_FIRST_NOTE } = await import('../../src/renderer/features/projects/ClosurePanel');
const { DecisionRequestView, copyDecisionRequest, readDecisionDocuments, missingTexts, missingPointsText, NAME_DECIDER_NOTE } = await import('../../src/renderer/features/projects/DecisionRequestDialog');
const { milestoneDecisionRequest } = await import('../../src/core/communications');
const { expectedDocumentRows, readEvidenceFacts } = await import('../../src/renderer/features/projects/ExpectedDocuments');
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

const reset = () => {
  calls.length = 0;
  for (const set of [denied, broken, damaged]) set.clear();
  details.clear();
  circuits.clear();
};
const atPoint = { phaseKey: first.key, at: { kind: 'point', phaseKey: first.key, pointId: 'pt_go' } } as const;

describe('j3b — lecture seule : documents.get et communications.copy, rien d’autre', () => {
  it('documents du point : versions lues par documents.get ; lecture refusée : ni libellé, ni référence, ni version ; copie : communications.copy', async () => {
    reset();
    denied.add('i-secret');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items }, undefined, atPoint, () => 'Sponsor');
    expect(docs).toEqual([
      { label: 'PV de recette', evidence: 'Visas nominatifs (Sponsor) sur la version courante', carrier: { ref: 'PV-1', currentVersion: 2, validatedVersion: 1 }, itemId: 'i-pv', exportLabel: 'Exporter une copie (.xlsx)…' },
      { label: 'Dossier secret', evidence: 'Déclaration simple', carrier: null, itemId: null, exportLabel: null, unreadable: true },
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
    // v4-suites D : les lectures de « Documents à fournir » (fiche et visas du porteur à visas), la fiche lue sert aussi à la version citée.
    expect(calls).toEqual(['documents.get', 'docReview.list', 'documents.get', 'communications.copy']);
  });

  it('panne de lecture (pas un refus) : la référence est citée, « version non lue », jamais « pas lisible avec vos droits »', async () => {
    reset();
    broken.add('i-pv');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items }, undefined, atPoint, () => 'Sponsor');
    expect(docs[0]).toMatchObject({ carrier: { ref: 'PV-1', readFailed: true }, exportLabel: null });
    expect(docs[0]!.unreadable).toBeUndefined();
    const r = milestoneDecisionRequest(
      { project: 'P', date: '07/12/2026', author: 'Claire', milestone: { kind: 'closure' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: docs.slice(0, 1), missing: [] },
      'text',
    )!;
    expect(r.body).toContain('PV-1 « PV de recette » : version non lue (la lecture a échoué, réessayez)');
    expect(r.body).not.toContain('vos droits');
  });

  it('bouton d’export : libellé exact de la fiche (extension de la version à transmettre), seulement pour une version intacte', async () => {
    reset();
    damaged.add('i-pv');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items }, undefined, atPoint, () => 'Sponsor');
    expect(docs[0]!.exportLabel).toBeNull();
    const html = renderToStaticMarkup(
      createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: null, format: 'mail', onFormat: () => undefined, onCopy: () => undefined, copying: false, error: null, documents: docs.slice(0, 1), onOpenDocument: () => undefined }),
    );
    expect(html).not.toContain('Exporter une copie');
    reset();
    const ok = await readDecisionDocuments({ method: { definition: def } as never, items }, undefined, atPoint, () => 'Sponsor');
    const shown = text(renderToStaticMarkup(createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: null, format: 'mail', onFormat: () => undefined, onCopy: () => undefined, copying: false, error: null, documents: ok, onOpenDocument: () => undefined })));
    expect(shown).toContain('PV-1 « PV de recette » — version 2 : « Exporter une copie (.xlsx)… »');
    expect(shown).not.toContain('.docx');
  });

  it('aucune écriture, aucun envoi : méthodes appelées par la fenêtre, le jalon, la clôture et la personne courante, toutes en lecture', () => {
    const methodsOf = (src: string) => [...new Set([...src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/call\(\s*'([^']+)'/g)].map((m) => m[1]!))].sort();
    const dialog = methodsOf(dialogSource);
    expect(dialog).toEqual(['communications.copy', 'documents.get']);
    // Écritures d'avant la tranche (décider, planifier, nommer, clôturer…) inchangées ; la seule méthode ajoutée est une lecture.
    expect(methodsOf(phasesSource)).toEqual(['phases.assignRole', 'phases.decide', 'phases.overview', 'phases.plan']);
    expect(methodsOf(closureSource)).toEqual(['phases.overview', 'projects.archive', 'projects.close', 'projects.closureOverview', 'projects.reopen', 'projects.unarchive']);
    expect(methodsOf(personSource)).toEqual(['access.status', 'profile.get']);
    for (const m of [...dialog, 'phases.overview', 'access.status', 'profile.get']) expect(CAPABILITY_PRECISIONS[m]?.nature, m).toBe('read');
    for (const w of ['mailsend', 'connectors.', 'history.']) for (const src of [dialogSource, closureSource, phasesSource, personSource]) expect(src, w).not.toContain(w);
  });
});

describe('j3b — porteur cité : celui de « Documents à fournir », sans seconde règle', () => {
  it('v4-suites D : deux porteurs « Validé » (PV-1 en version 1 sans visa, PV-4 en version 2 avec visa) : le message cite PV-4, comme « Documents à fournir »', async () => {
    reset();
    const pv4 = item('i-pv4', 'PV-4', 'doc_pv');
    const deux = [items[0]!, pv4];
    details.set('i-pv', { currentVersion: 1, lastValidatedVersion: 1, versions: [{ version: 1, intact: true, fileName: 'PV.docx' }] });
    details.set('i-pv4', { currentVersion: 2, lastValidatedVersion: 2, versions: [{ version: 1, intact: true, fileName: 'PV.docx' }, { version: 2, intact: true, fileName: 'PV v2.docx' }] });
    circuits.set('i-pv4', [{ version: 2, state: 'closed', reviewers: [{ accountId: null, name: 'Marie Martin', verdict: 'favorable' }] }]);
    const roles = [sponsor('Marie Martin')];
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items: deux }, undefined, atPoint, () => 'Sponsor', roles);
    const read = [...calls];
    expect(docs[0]).toEqual({ label: 'PV de recette', evidence: 'Visas nominatifs (Sponsor) sur la version courante', carrier: { ref: 'PV-4', currentVersion: 2, validatedVersion: 2 }, itemId: 'i-pv4', exportLabel: 'Exporter une copie (.docx)…' });
    // Le porteur de l'écran : mêmes faits (`readEvidenceFacts`), mêmes rôles, même règle (`providedIds[0] ?? openCarrierIds[0]`).
    const model = interpretMethod(def);
    const facts = await readEvidenceFacts(model, deux, first.key);
    const role = (key: string) => ({ key, label: 'Sponsor', person: 'Marie Martin', accountId: null });
    const screen = expectedDocumentRows(model, deux, undefined, first.key, { documents: facts, role }).find((x) => x.obligation.deliverable.id === 'doc_pv')!;
    expect(screen.providedIds[0] ?? screen.openCarrierIds[0]).toBe('i-pv4');
    const r = milestoneDecisionRequest(
      { project: 'P', date: '07/12/2026', author: 'Claire', milestone: { kind: 'point', phaseLabel: first.label, label: 'Go MEP' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: docs, missing: [] },
      'text',
    )!;
    expect(r.body).toContain('PV-4 « PV de recette » : version 2 à transmettre ; preuve exigée : Visas nominatifs (Sponsor) sur la version courante');
    expect(r.body).not.toContain('PV-1 « PV de recette »');
    expect(r.body).not.toContain('plusieurs documents le portent');
    // Aucune lecture de plus que l'écran (fiches et visas), aucune écriture ; la fiche lue sert à la version citée.
    // Fiche et visas de PV-1 et de PV-4 (le « Dossier secret » n'a pas de porteur ici) : rien d'autre, aucun second appel.
    expect(read).toEqual(['documents.get', 'docReview.list', 'documents.get', 'docReview.list']);
  });

  it('v4-suites D : fiche d’un porteur à visas refusée : document non nommé, une seule lecture (aucun second refus)', async () => {
    reset();
    denied.add('i-pv');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items: [items[0]!] }, undefined, atPoint, () => 'Sponsor', [sponsor('Marie Martin')]);
    expect(docs[0]).toEqual({ label: 'PV de recette', evidence: 'Visas nominatifs (Sponsor) sur la version courante', carrier: null, itemId: null, exportLabel: null, unreadable: true });
    expect(calls).toEqual(['documents.get']);
    reset();
    broken.add('i-pv');
    const panne = await readDecisionDocuments({ method: { definition: def } as never, items: [items[0]!] }, undefined, atPoint, () => 'Sponsor', [sponsor('Marie Martin')]);
    expect(panne[0]).toMatchObject({ carrier: { ref: 'PV-1', readFailed: true } });
    expect(calls).toEqual(['documents.get']);
  });

  it('v4-suites D : sans visa sur aucun porteur, le premier porteur en cours est cité (règle de l’écran), rôles passés ou non (`roles ?? []`)', async () => {
    reset();
    const pv4 = item('i-pv4', 'PV-4', 'doc_pv');
    const docs = await readDecisionDocuments({ method: { definition: def } as never, items: [items[0]!, pv4] }, undefined, atPoint, () => 'Sponsor', [sponsor('Marie Martin')]);
    expect(docs[0]!.carrier?.ref).toBe('PV-1');
    // Rôles non passés (ou non encore lus) : la règle de l'écran avec `roles ?? []` — le premier porteur en cours, jamais « plusieurs ».
    reset();
    details.set('i-pv4', { currentVersion: 2, lastValidatedVersion: 2, versions: [{ version: 2, intact: true, fileName: 'PV v2.docx' }] });
    circuits.set('i-pv4', [{ version: 2, state: 'closed', reviewers: [{ accountId: null, name: 'Marie Martin', verdict: 'favorable' }] }]);
    const sans = await readDecisionDocuments({ method: { definition: def } as never, items: [items[0]!, pv4] }, undefined, atPoint, () => 'Sponsor');
    const model = interpretMethod(def);
    const screen = expectedDocumentRows(model, [items[0]!, pv4], undefined, first.key, { documents: await readEvidenceFacts(model, [items[0]!, pv4], first.key), role: (key) => ({ key, label: 'Sponsor', person: null, accountId: null }) }).find((x) => x.obligation.deliverable.id === 'doc_pv')!;
    expect(sans[0]!.itemId).toBe(screen.providedIds[0] ?? screen.openCarrierIds[0]);
    expect(sans[0]!.carrier?.ref).toBe('PV-1');
    expect(sans[0]!.several).toBeUndefined();
  });

  it('déclaration simple : porteur du statut du noyau (celui qui fournit, comme l’écran) ; élément sans fichier géré : cité sans version, sans lecture', async () => {
    reset();
    const plain = { ...def, deliverables: [{ ...def.deliverables![0]!, evidence: undefined }] } as MethodDefinition;
    const brouillon = { ...item('i-pv2', 'PV-3', 'doc_pv'), state: 'brouillon' } as Item;
    let docs = await readDecisionDocuments({ method: { definition: plain } as never, items: [brouillon, items[0]!] }, undefined, atPoint, () => 'Sponsor');
    expect(docs.map((d) => d.carrier?.ref)).toEqual(['PV-1']);
    reset();
    const defNote = { ...def, objectTypes: [...def.objectTypes, { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], workflow: 'pv', fields: [] }], deliverables: [{ id: 'doc_note', label: 'Note', phase: first.key, typeKey: 'note', obligation: 'optional', point: 'pt_go' }] } as MethodDefinition;
    const note = { ...item('i-note', 'N-1', 'doc_note'), typeKey: 'note' } as Item;
    docs = await readDecisionDocuments({ method: { definition: defNote } as never, items: [note] }, undefined, atPoint, () => 'Sponsor');
    expect(docs[0]!.carrier).toEqual({ ref: 'N-1', currentVersion: null, validatedVersion: null, managed: false });
    expect(calls).toEqual([]);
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

describe('j3b — relance 1 : clôture, aperçu, valeurs à compléter, phrase unique', () => {
  const closureBase = { checks: [], decider: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' } };
  it('B1 — clôture avec des étapes non passées : le message dit ce qui manque (phrase de l’écran), jamais « Aucun prérequis non rempli »', () => {
    const target = closureRequestTarget({ ...closureBase, phasesComplete: false })!;
    expect(missingTexts(target)).toEqual([PHASES_FIRST_NOTE]);
    const r = milestoneDecisionRequest(
      { project: 'P', date: '07/12/2026', author: 'Claire', milestone: target.milestone, decider: target.decider, delegates: target.delegates, documents: [], missing: missingTexts(target) },
      'text',
    )!;
    expect(r.body).toContain(`- ${PHASES_FIRST_NOTE}`);
    expect(r.body).not.toContain('Aucun prérequis non rempli');
    // Étapes toutes passées, prérequis remplis : rien ne manque.
    expect(missingTexts(closureRequestTarget({ ...closureBase, phasesComplete: true })!)).toEqual([]);
    expect(closureRequestTarget({ checks: [], decider: null, phasesComplete: false })).toBeNull();
  });

  it('aperçu fidèle au texte copié : « Objet : … » au seul format mail ; Teams : l’objet en gras comme copié', () => {
    const input = { project: 'P', date: '07/12/2026', author: 'Claire', milestone: { kind: 'closure' as const }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: [], missing: [] };
    const view = (format: 'text' | 'mail' | 'teams' | 'rich') =>
      text(renderToStaticMarkup(createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: milestoneDecisionRequest(input, format)!, format, onFormat: () => undefined, onCopy: () => undefined, copying: false, error: null, documents: [], onOpenDocument: () => undefined })));
    expect(view('mail')).toContain('Objet : P — Décision attendue : clôture du projet');
    expect(view('text')).not.toContain('Objet');
    expect(view('text')).not.toContain('Décision attendue : clôture');
    expect(view('teams')).toContain('**P — Décision attendue : clôture du projet**');
    expect(view('teams')).not.toContain('Objet :');
    expect(view('rich')).not.toContain('Objet :');
  });

  it('signature absente : « À compléter dans le texte copié : Auteur. »', () => {
    const r = milestoneDecisionRequest({ project: 'P', date: '07/12/2026', author: null, milestone: { kind: 'closure' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: [], missing: [] }, 'mail')!;
    expect(r.missing).toEqual(['auteur']);
    const html = renderToStaticMarkup(createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: r, format: 'mail', onFormat: () => undefined, onCopy: () => undefined, copying: false, error: null, documents: [], onOpenDocument: () => undefined }));
    expect(text(html)).toContain('À compléter dans le texte copié : Auteur.');
    const signed = milestoneDecisionRequest({ project: 'P', date: '07/12/2026', author: 'Claire', milestone: { kind: 'closure' }, decider: { label: 'Sponsor', person: 'Marie Martin' }, delegates: [], documents: [], missing: [] }, 'mail')!;
    expect(renderToStaticMarkup(createElement(DecisionRequestView, { recipient: 'Marie Martin', rendered: signed, format: 'mail', onFormat: () => undefined, onCopy: () => undefined, copying: false, error: null, documents: [], onOpenDocument: () => undefined }))).not.toContain('À compléter');
  });

  it('« Points obligatoires à décider avant le passage » : une seule source pour l’écran du jalon et le message', () => {
    const o = phaseOverview('Marie Martin');
    overview = { ...o, missingPoints: [{ key: 'pt_go', label: 'Go MEP' }] };
    const html = render(createElement(PhasesTab, { ctx: ctx() }));
    expect(text(html)).toContain(missingPointsText([{ label: 'Go MEP' }]));
    expect(missingTexts({ checks: [], missingPoints: [{ label: 'Go MEP' }] })).toEqual([missingPointsText([{ label: 'Go MEP' }])]);
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    for (const src of [phasesSource, dialogSource]) expect(code(src).split('Points obligatoires à décider avant le passage').length - 1).toBe(src === dialogSource ? 1 : 0);
  });
});
