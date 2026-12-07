/**
 * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c, S10-c) — appliquer un scénario (`scenario-writes.ts`) avec un faux serveur qui garde chaque appel, et
 * ce que la fenêtre montre (rendu statique, comme `mandat-l4-2-simulation-ecran.test.ts`) : refus de droits avant toute écriture, simulation relue
 * différente, échec partiel défait, nom absent, « Annuler » qui garde ce qui a changé depuis, case D-274, texte de la décision, boutons, et aucune
 * création de décision sans le clic de la personne.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { WorkloadScenarioOption, WorkloadScenarioWrite } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { SCENARIO_NOTHING_WRITTEN, simulateWorkloadScenario } from '../../src/core/portfolio/workload-scenario';

const clientCalls: unknown[] = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (...args: unknown[]) => {
    clientCalls.push(args);
    return undefined;
  },
}));

const w = await import('../../src/renderer/features/portfolio/scenario-writes');
const dialog = await import('../../src/renderer/features/portfolio/WorkloadScenarioDialog');
type ScenarioCall = import('../../src/renderer/features/portfolio/scenario-writes').ScenarioCall;
type ApplyAsk = import('../../src/renderer/features/portfolio/scenario-writes').ApplyAsk;

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-3.ecran', version: '1.0.0' });

/* ------------------------------------------------------------------ Écritures d'un scénario montré (forme rendue par le moteur) */
const ancien: WorkloadScenarioWrite = {
  projectId: 'pj',
  projectName: 'École Jaurès',
  itemId: 'a',
  ref: 'A-2',
  title: 'Ancien relevé',
  rev: 2,
  fields: { debut: '2026-12-09', echeance: '2026-12-11' },
  before: { debut: null, echeance: '2026-11-27' },
};
const baies: WorkloadScenarioWrite = { projectId: 'pf', projectName: 'École Ferry', itemId: 'b', ref: 'A-3', title: 'Baies', rev: 7, fields: { debut: '2026-12-14', echeance: '2026-12-18' }, before: { debut: '2026-12-07', echeance: '2026-12-11' } };
const renfort: WorkloadScenarioWrite = { projectId: 'pf', projectName: 'École Ferry', itemId: 'c', ref: 'A-5', title: 'Serveurs', rev: 1, fields: {}, before: {}, parts: { before: [], after: [{ resource: 'Paul', percent: 50 }] } };
/** `projects: []` : l'écran ne lit que `writes` (jamais les déplacements) pour écrire. */
const optionOf = (writes: WorkloadScenarioWrite[], warning: string | null = null): WorkloadScenarioOption => ({
  applied: writes.map((x, index) => ({ index, text: `${x.projectName} · ${x.ref} ${x.title} : changé`, warning: index === 0 ? warning : null })),
  refused: [],
  projects: [],
  alerts: 0,
  writes,
});

interface State {
  items: Map<string, { id: string; rev: number; fields: Record<string, unknown>; deletedAt: null }>;
  parts: Map<string, { personId: string; percent: number }[]>;
  people: { personId: string; name: string }[];
  fresh: WorkloadScenarioOption | null;
  failUpdate?: string;
  failAssign?: boolean;
}
function fake(over: Partial<State> = {}) {
  const st: State = {
    items: new Map([
      ['a', { id: 'a', rev: 2, fields: { echeance: '2026-11-27', responsable: 'Claire' }, deletedAt: null }],
      ['b', { id: 'b', rev: 7, fields: { debut: '2026-12-07', echeance: '2026-12-11', responsable: 'Claire' }, deletedAt: null }],
      ['c', { id: 'c', rev: 1, fields: { responsable: 'Claire' }, deletedAt: null }],
    ]),
    parts: new Map(),
    people: [
      { personId: 'p-claire', name: 'Claire' },
      { personId: 'p-paul', name: 'Paul' },
    ],
    fresh: optionOf([ancien, baies, renfort]),
    ...over,
  };
  const calls: [string, Record<string, unknown>][] = [];
  const call = (async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    switch (method) {
      case 'portfolio.workload':
        return { scenario: st.fresh ? { options: [structuredClone(st.fresh)] } : undefined };
      case 'projects.get':
        return { project: { id: params.id, name: params.id === 'pj' ? 'École Jaurès' : 'École Ferry', status: 'active' } as unknown as Project, method: { definition: def }, moduleData: {} };
      case 'items.get':
        return structuredClone(st.items.get(params.id as string));
      case 'items.update': {
        const it = st.items.get(params.id as string)!;
        if (st.failUpdate === params.id) throw new Error('coupure du serveur');
        if (it.rev !== params.rev) throw new Error('Élément modifié entre-temps.');
        it.fields = { ...it.fields, ...(params.fields as Record<string, unknown>) };
        for (const [k, v] of Object.entries(it.fields)) if (v === null) delete it.fields[k];
        it.rev += 1;
        return structuredClone(it);
      }
      case 'resources.project':
        return {
          items: [...st.items.keys()].map((id) => ({ itemId: id, parts: (st.parts.get(id) ?? []).map((p) => ({ ...p, name: st.people.find((x) => x.personId === p.personId)?.name ?? null })) })),
          people: st.people,
        };
      case 'resources.assign':
        if (st.failAssign) throw new Error('personne absente de la liste');
        st.parts.set(params.itemId as string, params.parts as { personId: string; percent: number }[]);
        return {};
      case 'items.list':
        return [];
      default:
        throw new Error(`appel inattendu ${method}`);
    }
  }) as unknown as ScenarioCall;
  return { st, calls, call, writes: () => calls.filter(([m]) => m === 'items.update' || m === 'resources.assign') };
}
const decideAll =
  (map: Record<string, 'yes' | 'partial' | 'no'> = {}) =>
  async (method: string, projectId: string) => ({ permission: map[`${method}:${projectId}`] ?? 'yes' });
/** Simulation montrée issue des changements composés (cas ordinaire) : `shownFor` et `composed` identiques. */
const current = { shownFor: { resource: 'Claire', unit: 'j', options: [{ changes: [] }] }, composed: { resource: 'Claire', unit: 'j', options: [{ changes: [] }] } };
const ask = (shown: WorkloadScenarioOption, confirmed = false): ApplyAsk => ({
  period: 'week',
  includeClosed: false,
  scenario: { resource: 'Claire', unit: 'j', options: [{ changes: [] }] },
  index: 0,
  shown,
  confirmed,
});

describe('mandat-l4-3 — droits relus avant toute écriture, pour chaque projet touché', () => {
  it('« no » sur le second projet : rien n’est écrit, le projet est nommé', async () => {
    const f = fake();
    const r = await w.applyScenario(f.call, decideAll({ 'items.update:pf': 'no' }), ask(optionOf([ancien, baies, renfort])));
    expect(r).toEqual({ ok: false, text: w.projectRefused('École Ferry', w.WHY_ITEMS) });
    expect(f.writes()).toEqual([]);
  });

  it('« partial » vaut non (D-274 m3/m4) ; droit `resources.assign` exigé seulement s’il y a des parts', async () => {
    const f = fake();
    expect(await w.applyScenario(f.call, decideAll({ 'items.update:pj': 'partial' }), ask(optionOf([ancien, baies, renfort])))).toEqual({ ok: false, text: w.projectRefused('École Jaurès', w.WHY_ITEMS) });
    expect(await w.applyScenario(f.call, decideAll({ 'resources.assign:pf': 'partial' }), ask(optionOf([ancien, baies, renfort])))).toEqual({ ok: false, text: w.projectRefused('École Ferry', w.WHY_ASSIGN) });
    expect(f.writes()).toEqual([]);
    const g = fake({ fresh: optionOf([ancien, baies]) });
    expect((await w.applyScenario(g.call, decideAll({ 'resources.assign:pf': 'no', 'resources.assign:pj': 'no' }), ask(optionOf([ancien, baies])))).ok).toBe(true);
  });

  it('projet clos : refusé avant toute écriture', async () => {
    const f = fake({ fresh: optionOf([ancien]) });
    const closed = (async (method: string, params: Record<string, unknown>) =>
      method === 'projects.get' ? { project: { id: params.id, status: 'closed' }, method: { definition: def }, moduleData: {} } : f.call(method as never, params as never)) as unknown as ScenarioCall;
    expect(await w.applyScenario(closed, decideAll(), ask(optionOf([ancien])))).toEqual({ ok: false, text: w.projectRefused('École Jaurès', w.WHY_NOT_WRITABLE) });
    expect(f.writes()).toEqual([]);
  });
});

describe('mandat-l4-3 — nouvelle simulation, parts, échec partiel', () => {
  it('simulation relue différente (révision changée) : rien n’est écrit, la nouvelle simulation est rendue à relire', async () => {
    const f = fake({ fresh: optionOf([ancien, { ...baies, rev: 8 }, renfort]) });
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    expect(r.ok).toBe(false);
    expect(r.text).toBe(w.CHANGED_SINCE_SHOWN);
    expect(r.ok === false && r.fresh?.options[0]!.writes[1]!.rev).toBe(8);
    expect(f.calls.map(([m]) => m)).toEqual(['portfolio.workload']);
  });

  it('simulation non rendue (lecteur partiel) : rien n’est écrit', async () => {
    const f = fake({ fresh: null });
    expect(await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien])))).toEqual({ ok: false, text: w.NOT_RENDERED });
  });

  it('écrit exactement `writes` (champs, `rev`, puis parts avec l’identifiant de la personne), dans l’ordre ; jamais recalculé à l’écran', async () => {
    const f = fake();
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    expect(r.ok).toBe(true);
    expect(f.writes()).toEqual([
      ['items.update', { id: 'a', rev: 2, fields: ancien.fields }],
      ['items.update', { id: 'b', rev: 7, fields: baies.fields }],
      ['resources.assign', { projectId: 'pf', itemId: 'c', parts: [{ personId: 'p-paul', percent: 50 }] }],
    ]);
    expect(r.text).toBe('Scénario A appliqué : 3 éléments écrits (École Jaurès : A-2 ; École Ferry : A-3, A-5). Un seul « Annuler » défait l’ensemble.');
  });

  it('parts : l’avant lu doit être celui de la simulation ; une personne absente de la liste est refusée ; rien n’est écrit', async () => {
    const changed = fake({ parts: new Map([['c', [{ personId: 'p-claire', percent: 20 }]]]), fresh: optionOf([ancien, renfort]) });
    expect(await w.applyScenario(changed.call, decideAll(), ask(optionOf([ancien, renfort])))).toEqual({ ok: false, text: w.partsChanged('A-5 (École Ferry)') });
    expect(changed.writes()).toEqual([]);
    const missing = fake({ people: [{ personId: 'p-claire', name: 'Claire' }], fresh: optionOf([ancien, renfort]) });
    expect(await w.applyScenario(missing.call, decideAll(), ask(optionOf([ancien, renfort])))).toEqual({ ok: false, text: w.personMissing('Paul', 'A-5 (École Ferry)') });
    expect(missing.writes()).toEqual([]);
  });

  it('échec en cours (coupure sur « Baies ») : la reprise déjà écrite sur Jaurès est défaite et la phrase le dit élément par élément', async () => {
    const f = fake({ fresh: optionOf([ancien, baies, renfort]), failUpdate: 'b' });
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    expect(r.ok).toBe(false);
    expect(r.text).toBe('Arrêt sur A-3 (École Ferry) : coupure du serveur. Ce qui avait été écrit est défait. Remis comme avant : A-2 (École Jaurès).');
    expect(f.st.items.get('a')!.fields).toEqual({ echeance: '2026-11-27', responsable: 'Claire' });
    expect(f.calls.some(([m]) => m === 'resources.assign')).toBe(false);
  });

  it('échec sur les parts : les dates déjà écrites sur les deux projets sont défaites', async () => {
    const f = fake({ failAssign: true });
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    expect(r.ok).toBe(false);
    expect(r.text).toContain('Arrêt sur A-5 (École Ferry) : personne absente de la liste.');
    expect(r.ok === false && r.undone?.restored.sort()).toEqual(['A-2 (École Jaurès)', 'A-3 (École Ferry)']);
    expect(f.st.items.get('b')!.fields).toMatchObject({ debut: '2026-12-07', echeance: '2026-12-11' });
  });
});

describe('mandat-l4-3 — une seule annulation', () => {
  it('« Annuler » remet tout, sauf ce qui a changé depuis (gardé, et dit)', async () => {
    const f = fake();
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    if (!r.ok) throw new Error(r.text);
    // « Baies » est modifié à la main après l'application.
    const b = f.st.items.get('b')!;
    b.fields = { ...b.fields, echeance: '2026-12-31' };
    b.rev += 1;
    const report = await w.undoScenario(f.call, r.undo);
    expect(report.restored.sort()).toEqual(['A-2 (École Jaurès)', 'A-5 (École Ferry)']);
    expect(report.kept).toEqual([{ label: 'A-3 (École Ferry)', why: 'changé depuis' }]);
    expect(w.undoText(report)).toBe('Remis comme avant : A-2 (École Jaurès), A-5 (École Ferry). Gardés : A-3 (École Ferry) (changé depuis).');
    expect(f.st.items.get('a')!.fields).toEqual({ echeance: '2026-11-27', responsable: 'Claire' });
    expect(f.st.parts.get('c')).toEqual([]);
    expect(f.st.items.get('b')!.fields.echeance).toBe('2026-12-31');
  });
});

describe('mandat-l4-3 — case D-274', () => {
  const warned = optionOf([baies], 'Élément déjà commencé : …');
  it('sans la case cochée, rien n’est écrit ; cochée, le scénario s’applique', async () => {
    const f = fake({ fresh: warned });
    expect(w.needsD274(warned)).toBe(true);
    expect(await w.applyScenario(f.call, decideAll(), ask(warned, false))).toEqual({ ok: false, text: w.D274_REQUIRED });
    expect(f.writes()).toEqual([]);
    expect((await w.applyScenario(f.call, decideAll(), ask(warned, true))).ok).toBe(true);
  });

  it('la fenêtre montre la case et garde le bouton désactivé tant qu’elle n’est pas cochée', () => {
    const props = { option: warned, label: 'Appliquer le scénario A', letter: 'A', ...current, onConfirm: () => undefined, disabled: false, onApply: () => undefined };
    const off = renderToStaticMarkup(createElement(dialog.ApplyBar, { ...props, confirmed: false }));
    expect(off).toContain('data-scenario="d274"');
    expect(off).toContain(w.D274_CHECK);
    expect(off).toMatch(/<button[^>]*disabled=""[^>]*>Appliquer le scénario A<\/button>/);
    const on = renderToStaticMarkup(createElement(dialog.ApplyBar, { ...props, confirmed: true }));
    expect(on).not.toMatch(/<button[^>]*disabled=""[^>]*>Appliquer le scénario A<\/button>/);
    const plain = renderToStaticMarkup(createElement(dialog.ApplyBar, { ...props, option: optionOf([ancien]), confirmed: false }));
    expect(plain).not.toContain('data-scenario="d274"');
  });
});

describe('mandat-l4-3 — boutons', () => {
  it('« Appliquer le scénario A/B » ; « Confirmer la reprise » pour une reprise du retard (EXT-C-c)', () => {
    expect(w.applyLabel([{ kind: 'postpone', itemId: 'b', workdays: 5 }], 'A')).toBe('Appliquer le scénario A');
    expect(w.applyLabel([{ kind: 'reassign', itemId: 'b', to: 'Paul' }], 'B')).toBe('Appliquer le scénario B');
    expect(w.applyLabel([{ kind: 'catchUp', itemId: 'a', periods: 1 }], 'A')).toBe('Confirmer la reprise');
    expect(w.applyLabel([{ kind: 'catchUp', itemId: 'a', periods: 1 }, { kind: 'postpone', itemId: 'b', workdays: 1 }], 'A')).toBe('Appliquer le scénario A');
  });

  it('un scénario avec un changement refusé, ou qui ne change rien, n’offre aucun bouton', async () => {
    const refused = { ...optionOf([ancien]), refused: [{ index: 1, text: 'Changement 2 non simulé' }] };
    const html = renderToStaticMarkup(createElement(dialog.ApplyBar, { option: refused, label: 'Appliquer le scénario A', letter: 'A', ...current, confirmed: false, onConfirm: () => undefined, disabled: false, onApply: () => undefined }));
    expect(html).toContain(w.NOT_APPLICABLE_REFUSED);
    expect(html).not.toContain('<button');
    expect(w.notApplicable(optionOf([]))).toBe(w.NOTHING_TO_WRITE);
    const f = fake();
    expect(await w.applyScenario(f.call, decideAll(), ask(refused))).toEqual({ ok: false, text: w.NOT_APPLICABLE_REFUSED });
    expect(f.calls).toEqual([]);
  });

  it('après l’application : « Annuler » (tant qu’il reste à faire) et « Consigner la décision », aucun projet choisi par défaut ; aucun appel au rendu', () => {
    clientCalls.length = 0;
    const draft = { title: 'Arbitrage', description: 'Texte' };
    const projects = [
      { id: 'pf', name: 'École Ferry' },
      { id: 'pj', name: 'École Jaurès' },
    ];
    const undo = { steps: [], assigns: [], labels: {} };
    const html = renderToStaticMarkup(createElement(dialog.AppliedBar, { state: { undo, draft, projects, undone: false }, disabled: false, onUndo: () => undefined, onConsigned: () => undefined }));
    expect(html).toContain('>Annuler</button>');
    expect(html).toContain('<option value="" selected="">— choisir —</option>');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Consigner la décision<\/button>/);
    const done = renderToStaticMarkup(createElement(dialog.AppliedBar, { state: { undo: null, draft, projects, undone: false }, disabled: false, onUndo: () => undefined, onConsigned: () => undefined }));
    expect(done).not.toContain('>Annuler</button>');
    expect(clientCalls).toEqual([]);
  });
});

describe('mandat-l4-3 — S10-c : la décision consignée', () => {
  let n = 0;
  const item = (projectId: string, title: string, fields: FieldValues) => ({ id: `i${++n}`, projectId, typeKey: 'action', ref: `A-${n}`, title, state: 'a_faire', fields, rev: 1, deletedAt: null }) as unknown as Item;
  const b = item('pf', 'Baies', { responsable: 'Claire', charge: 3, debut: '2026-12-07', echeance: '2026-12-11' });
  const c = item('pj', 'Câblage', { responsable: 'Claire', charge: 3, debut: '2026-12-07', echeance: '2026-12-11' });
  const result = simulateWorkloadScenario(
    {
      projects: [
        { project: { id: 'pj', name: 'École Jaurès' } as unknown as Project, def, items: [c] },
        { project: { id: 'pf', name: 'École Ferry' } as unknown as Project, def, items: [b] },
      ],
      period: 'week',
      capacities: [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 4, updatedAt: '', updatedBy: '' }],
      includeClosed: false,
      asOf: '2026-12-09',
    },
    { resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'postpone', itemId: b.id, workdays: 5 }] }] },
  );

  it('titre et texte : scénario, changements, chiffres avant et après, projets et éléments cités par leur référence, sans lien', () => {
    const d = w.decisionDraft({ result, index: 0, written: result.options[0]!.writes, period: 'week', today: '2026-12-09' });
    expect(d.title).toBe('Arbitrage de charge : scénario A retenu (Claire)');
    const lines = d.description.split('\n');
    expect(lines[0]).toBe('Scénario A retenu et appliqué le 09/12/2026 depuis le portefeuille (charge partagée, unité j).');
    expect(d.description).toContain(`- École Ferry · ${b.ref} Baies : repoussé de 5 jours de travail`);
    expect(d.description).toContain('Chiffres de Claire — avant : cette semaine : 6 j prévus, surcharge de 2 j ;');
    expect(d.description).toContain('Après : cette semaine : 3 j prévus, 1 j disponible ;');
    expect(d.description).toContain(`- École Ferry (fin du projet 11/12/2026 → 18/12/2026) : ${b.ref} Baies`);
    expect(lines.at(-1)).toBe(w.DECISION_NO_LINK);
  });

  it('fiche préremplie dans le type « décision » de la méthode (titre, description) ; sans ce type, la phrase le dit', () => {
    const d = { title: 'T', description: 'D' };
    expect(w.decisionPreset(def, d)).toEqual({ typeKey: 'decision', preset: { title: 'T', fields: { description: 'D' } } });
    const without = { ...def, objectTypes: def.objectTypes.filter((t) => !t.traits.includes('decision')) };
    expect(w.decisionPreset(without, d)).toHaveProperty('why');
  });

  it('« Consigner la décision » prépare la fiche sans rien créer ; droit `items.create` exigé (« partial » vaut non)', async () => {
    const f = fake();
    const p = await w.prepareDecision(f.call, decideAll(), 'pf', { title: 'T', description: 'D' });
    expect(p).toMatchObject({ ok: true, typeKey: 'decision', preset: { title: 'T', fields: { description: 'D' } } });
    expect(f.calls.map(([m]) => m)).toEqual(['projects.get', 'items.list']);
    const g = fake();
    expect(await w.prepareDecision(g.call, decideAll({ 'items.create:pf': 'partial' }), 'pf', { title: 'T', description: 'D' })).toEqual({ ok: false, why: w.DECISION_RIGHT });
    expect(g.calls).toEqual([]);
  });

  it('guide 07 : appliquer, confirmer la reprise, annuler, consigner la décision ; « rien n’est écrit » inchangé', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
    const guide = fs.readFileSync(new URL('../../docs/guide/07-portefeuille.md', import.meta.url), 'utf8');
    expect(guide).toContain(SCENARIO_NOTHING_WRITTEN);
    for (const t of ['« Appliquer le scénario A »', '« Confirmer la reprise »', '« Consigner la décision »', 'un seul « Annuler »']) expect(guide).toContain(t);
  });
});

/* ------------------------------------------------------------------ Reprise après relecture indépendante */

describe('mandat-l4-3 (relecture) — « Annuler » : une affectation changée depuis est gardée, et dite', () => {
  it('renfort de Paul, puis parts remplacées par Zoé 30 % : « Annuler » garde A-5 et ses parts restent [Zoé 30]', async () => {
    const f = fake({ people: [{ personId: 'p-claire', name: 'Claire' }, { personId: 'p-paul', name: 'Paul' }, { personId: 'p-zoe', name: 'Zoé' }] });
    const r = await w.applyScenario(f.call, decideAll(), ask(optionOf([ancien, baies, renfort])));
    if (!r.ok) throw new Error(r.text);
    expect(f.st.parts.get('c')).toEqual([{ personId: 'p-paul', percent: 50 }]);
    // Les parts de « Serveurs » sont remplacées à la main après l'application.
    f.st.parts.set('c', [{ personId: 'p-zoe', percent: 30 }]);
    const before = f.writes().length;
    const report = await w.undoScenario(f.call, r.undo);
    expect(report.kept).toEqual([{ label: 'A-5 (École Ferry)', why: 'affectations changées depuis' }]);
    expect(report.restored.sort()).toEqual(['A-2 (École Jaurès)', 'A-3 (École Ferry)']);
    expect(f.st.parts.get('c')).toEqual([{ personId: 'p-zoe', percent: 30 }]);
    // Aucun `resources.assign` pendant l'annulation : seules les dates sont remises.
    expect(f.writes().slice(before).map(([m]) => m)).toEqual(['items.update', 'items.update']);
    expect(w.undoText(report)).toContain('Gardés : A-5 (École Ferry) (affectations changées depuis).');
  });
});

describe('mandat-l4-3 (relecture) — « Consigner la décision » dans un projet clos ou une copie', () => {
  const withProject = (f: ReturnType<typeof fake>, project: Record<string, unknown>) =>
    (async (method: string, params: Record<string, unknown>) =>
      method === 'projects.get' ? { project: { id: params.id, ...project }, method: { definition: def }, moduleData: {} } : f.call(method as never, params as never)) as unknown as ScenarioCall;
  for (const [label, project] of [
    ['projet clos', { status: 'closed' }],
    ['copie partielle', { status: 'active', copy: true }],
  ] as const) {
    it(`${label} : la fiche de décision ne s’ouvre pas, la phrase le dit, rien n’est lu de plus`, async () => {
      const f = fake();
      expect(await w.prepareDecision(withProject(f, project), decideAll(), 'pf', { title: 'T', description: 'D' })).toEqual({ ok: false, why: w.DECISION_PROJECT_CLOSED });
      expect(f.calls.map(([m]) => m)).toEqual([]);
    });
  }
});

describe('mandat-l4-3 (relecture) — après « Annuler », plus de décision « appliqué » à consigner', () => {
  const applied = {
    undo: { steps: [], assigns: [], labels: {} },
    draft: { title: 'Arbitrage de charge : scénario A retenu (Claire)', description: 'Scénario A retenu et appliqué le 09/12/2026…' },
    projects: [{ id: 'pf', name: 'École Ferry' }],
    undone: false,
  };
  const render = (state: typeof applied) =>
    renderToStaticMarkup(createElement(dialog.AppliedBar, { state, disabled: false, onUndo: () => undefined, onConsigned: () => undefined }));

  it('appliqué : « Annuler » et « Consigner la décision » ; annulé : ni l’un ni l’autre, la phrase le dit', () => {
    const before = render(applied);
    expect(before).toContain('>Annuler</button>');
    expect(before).toContain('data-scenario="decision"');
    const after = w.afterUndo(applied);
    expect(after).toMatchObject({ undo: null, undone: true });
    const html = render(after as typeof applied);
    expect(html).not.toContain('>Annuler</button>');
    expect(html).not.toContain('data-scenario="decision"');
    expect(html).not.toContain('Consigner la décision');
    expect(html).toContain(w.DECISION_UNDONE);
  });
});

describe('mandat-l4-3 (relecture) — simulation en échec après un changement composé : l’ancienne ne s’applique pas', () => {
  const requests = () => ({
    a: w.scenarioRequest('Claire', 'j', [[{ kind: 'postpone', itemId: 'b', workdays: 5 }], []]),
    b: w.scenarioRequest('Claire', 'j', [[{ kind: 'postpone', itemId: 'b', workdays: 5 }], [{ kind: 'reassign', itemId: 'b', to: 'Paul', percent: 50 }]]),
  });

  it('demande : B vide n’est pas envoyé ; la simulation montrée vaut seulement pour la composition qui l’a produite', () => {
    const { a, b } = requests();
    expect(a).toEqual({ resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'postpone', itemId: 'b', workdays: 5 }] }] });
    expect(b.options).toHaveLength(2);
    expect(w.shownIsCurrent(a, structuredClone(a))).toBe(true);
    expect(w.shownIsCurrent(a, b)).toBe(false);
    expect(w.shownIsCurrent(null, a)).toBe(false);
  });

  it('la fenêtre ne propose pas d’appliquer une simulation qui ne correspond plus aux changements composés', () => {
    const { a, b } = requests();
    const props = { option: optionOf([baies]), label: 'Appliquer le scénario A', letter: 'A', confirmed: false, onConfirm: () => undefined, disabled: false, onApply: () => undefined };
    const ok = renderToStaticMarkup(createElement(dialog.ApplyBar, { ...props, shownFor: a, composed: a }));
    expect(ok).toMatch(/<button[^>]*>Appliquer le scénario A<\/button>/);
    expect(ok).not.toMatch(/<button[^>]*disabled=""[^>]*>Appliquer le scénario A<\/button>/);
    const stale = renderToStaticMarkup(createElement(dialog.ApplyBar, { ...props, shownFor: a, composed: b }));
    expect(stale).not.toContain('<button');
    expect(stale).toContain(w.STALE_SIMULATION);
  });
});
