/**
 * Mandat D-288, tranche l4-5 (S12-a à S12-d) — relève d'une personne depuis la charge partagée : boutons « Relève… » et « Relève d'une personne… »,
 * écritures (`handover-writes.ts`) contre un faux serveur qui garde chaque appel (comptes « N réaffectées, M refusées », droit partiel refusé avant
 * toute écriture, « Annuler » qui garde ce qui a changé depuis, copie en échec), lecture (`handover-load.ts`) d'un compte qui ne lit pas tout, et
 * ce que montre la fenêtre (rendu statique, comme `mandat-l4-3-application.test.ts`). Données fictives (Paul, Marie Martin, Claire).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { HandoverCandidate } from '../../src/core/resources/handover';

let shared: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.setCapacity')) return q('yes');
    if (src.includes('portfolio.workload')) return q(shared);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { WorkloadPanel } = await import('../../src/renderer/features/portfolio/WorkloadPanel');
const writes = (await import('../../src/renderer/features/portfolio/handover-writes').catch(() => ({}))) as Partial<typeof import('../../src/renderer/features/portfolio/handover-writes')>;
const load = (await import('../../src/renderer/features/portfolio/handover-load').catch(() => ({}))) as Partial<typeof import('../../src/renderer/features/portfolio/handover-load')>;
const dialog = (await import('../../src/renderer/features/portfolio/HandoverDialog').catch(() => ({}))) as Partial<typeof import('../../src/renderer/features/portfolio/HandoverDialog')>;
const core = await import('../../src/core/resources/handover').catch(() => null);

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const rowOf = (html: string, name: string) => html.split(`data-resource="${name}"`)[1]!.split('</tr>')[0]!;

const period = { key: '2026-12-07', label: 'Semaine du 07/12/2026', start: '2026-12-07', end: '2026-12-13' };
const resource = (name: string | null, total: number) => ({
  resource: name,
  label: name ?? 'Sans ressource',
  capacity: name ? 4 : null,
  cells: [{ period: period.key, load: total, overload: false, contributions: [] }],
  total,
  unscheduled: 0,
  overloadedPeriods: 0,
  byProject: [],
});
const sharedOf = (resources: object[]) => ({
  period: 'week',
  includeClosed: false,
  groups: [{ unit: 'j', periods: [period], resources, unscheduled: [] }],
  projects: [{ projectId: 'pf', projectName: 'École Ferry', configured: true, unit: 'j', reason: null }],
  alerts: [],
  nameWarnings: [],
  explanations: [],
});

describe('mandat-l4-5 — points d’entrée dans la charge partagée', () => {
  it('« Relève… » sur la ligne de chaque personne (même sans charge), jamais pour « Sans ressource » ; « Relève d’une personne… » en tête', () => {
    shared = sharedOf([resource('Paul', 6), resource('Marie Martin', 0), resource(null, 2)]);
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(rowOf(html, 'Paul')).toContain('data-portfolio="releve"');
    expect(rowOf(html, 'Paul')).toContain('aria-label="Relève de Paul : réaffecter ses actions ouvertes"');
    expect(rowOf(html, 'Paul')).toContain('Relève…');
    expect(rowOf(html, 'Marie Martin')).toContain('data-portfolio="releve"');
    expect(rowOf(html, 'Sans ressource')).not.toContain('data-portfolio="releve"');
    expect(html).toContain('data-portfolio="releve-personne"');
    expect(html).toContain('Relève d’une personne…');
  });

  it('« Relève d’une personne… » aussi quand aucune charge n’est renseignée', () => {
    shared = { ...sharedOf([]), groups: [] };
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(html).toContain('Relève d’une personne…');
  });
});

/* ------------------------------------------------------------------ Faux serveur */
const cand = (projectId: string, projectName: string, itemId: string, ref: string, rev = 3): HandoverCandidate => ({ projectId, projectName, itemId, ref, title: `Titre ${ref}`, rev, field: 'responsable', due: null });
const baies = cand('pf', 'École Ferry', 'b', 'A-3');
const recette = cand('pf', 'École Ferry', 'r', 'A-4');
const fibre = cand('pj', 'École Jaurès', 'f', 'A-7');

interface St {
  items: Map<string, { id: string; rev: number; fields: Record<string, unknown>; deletedAt: string | null }>;
  status: Record<string, string>;
  failCopy?: boolean;
}
function fake(over: Partial<St> = {}) {
  const st: St = {
    items: new Map([
      ['b', { id: 'b', rev: 3, fields: { responsable: 'Paul' }, deletedAt: null }],
      ['r', { id: 'r', rev: 3, fields: { responsable: 'Paul' }, deletedAt: null }],
      ['f', { id: 'f', rev: 3, fields: { responsable: 'Paul' }, deletedAt: null }],
    ]),
    status: { pf: 'active', pj: 'active' },
    ...over,
  };
  const calls: [string, Record<string, unknown>][] = [];
  const call = (async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    switch (method) {
      case 'projects.get':
        if (!(params.id as string in st.status)) throw new Error('Projet introuvable.');
        return { project: { id: params.id, name: params.id === 'pf' ? 'École Ferry' : 'École Jaurès', status: st.status[params.id as string] } as unknown as Project, method: { definition: simpleMethod } };
      case 'items.get':
        return structuredClone(st.items.get(params.id as string));
      case 'items.update': {
        const it = st.items.get(params.id as string)!;
        if (it.rev !== params.rev) throw new Error('Cet élément a été modifié entre-temps. Rechargez-le puis recommencez.');
        if (it.deletedAt) throw new Error('Cet élément est supprimé : restaurez-le avant de le modifier.');
        it.fields = { ...it.fields, ...(params.fields as Record<string, unknown>) };
        it.rev += 1;
        return structuredClone(it);
      }
      case 'communications.copy':
        if (st.failCopy) throw new Error('presse-papiers indisponible');
        return { copied: true, withHtml: false };
      default:
        throw new Error(`appel inattendu ${method}`);
    }
  }) as never;
  return { st, calls, call, writes: () => calls.filter(([m]) => m === 'items.update') };
}
const decideAll =
  (map: Record<string, 'yes' | 'partial' | 'no'> = {}) =>
  async (method: string, projectId: string) => ({ permission: map[`${method}:${projectId}`] ?? 'yes' });

describe('mandat-l4-5 — réaffecter, élément par élément, sans arrêt au premier refus', () => {
  it('le module d’écriture existe', () => {
    expect(typeof writes.reassignActions).toBe('function');
  });

  it('« 2 réaffectées, 1 refusée » : la révision dépassée de A-7 est refusée et dite, A-3 et A-4 sont écrits ; seul le champ « responsable » change', async () => {
    const f = fake();
    f.st.items.get('f')!.rev = 9; // changé depuis la lecture
    const r = await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [baies, fibre, recette] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.written.map((c) => c.ref)).toEqual(['A-3', 'A-4']);
    expect(r.refused.map((x) => [x.candidate.ref, x.why])).toEqual([['A-7', core!.REFUSED_STALE]]);
    expect(r.text).toBe(`2 réaffectées à Marie Martin, 1 refusée : A-7 (École Jaurès) — ${core!.REFUSED_STALE}. Un seul « Annuler » défait la relève.`);
    expect(f.writes().map(([, p]) => [p.id, p.fields])).toEqual([
      ['b', { responsable: 'Marie Martin' }],
      ['f', { responsable: 'Marie Martin' }],
      ['r', { responsable: 'Marie Martin' }],
    ]);
    expect(f.st.items.get('f')!.fields.responsable).toBe('Paul');
  });

  it('élément supprimé depuis la lecture : refusé avec sa raison, les autres écrits', async () => {
    const f = fake();
    Object.assign(f.st.items.get('r')!, { deletedAt: '2026-12-09T10:00:00.000Z', rev: 4 });
    const r = await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [baies, recette] });
    expect(r.ok && r.refused.map((x) => x.why)).toEqual([core!.REFUSED_DELETED]);
    expect(r.ok && r.written.map((c) => c.ref)).toEqual(['A-3']);
  });

  it('droit partiel sur « École Ferry » : refus avant toute écriture, sans aucun appel d’écriture', async () => {
    const f = fake();
    const r = await writes.reassignActions!(f.call, decideAll({ 'items.update:pf': 'partial' }), { from: 'Paul', to: 'Marie Martin', candidates: [fibre, baies] });
    expect(r).toEqual({ ok: false, text: 'Rien n’est écrit : votre compte ne peut pas modifier tous les éléments de ce projet (« École Ferry »).' });
    expect(f.writes()).toEqual([]);
  });

  it('projet archivé entre-temps : refus avant toute écriture ; projet qui ne se lit plus : refus sans le nommer', async () => {
    const f = fake({ status: { pf: 'archived', pj: 'active' } });
    const r = await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [fibre, baies] });
    expect(r).toEqual({ ok: false, text: 'Rien n’est écrit : ce projet n’est pas modifiable (clos, archivé, ou copie) (« École Ferry »).' });
    const g = fake({ status: { pj: 'active' } });
    const u = await writes.reassignActions!(g.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [fibre, baies] });
    expect(u.ok).toBe(false);
    expect(u.text).toBe(writes.PROJECT_UNREAD);
    expect(u.text).not.toContain('Ferry');
    expect(f.writes()).toEqual([]);
    expect(g.writes()).toEqual([]);
  });

  it('rien de coché, personne vide ou identique : rien n’est écrit, ni lu', async () => {
    const f = fake();
    expect(await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [] })).toEqual({ ok: false, text: writes.NOTHING_CHECKED });
    expect(await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: '  ', candidates: [baies] })).toEqual({ ok: false, text: writes.NO_REPLACEMENT });
    expect(await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Paul', candidates: [baies] })).toEqual({ ok: false, text: writes.SAME_PERSON });
    expect(f.calls).toEqual([]);
  });

  it('un seul « Annuler » : remet ce qui porte encore Marie Martin ; un élément changé depuis est gardé, et c’est dit', async () => {
    const f = fake();
    const r = await writes.reassignActions!(f.call, decideAll(), { from: 'Paul', to: 'Marie Martin', candidates: [baies, recette, fibre] });
    if (!r.ok || !r.undo) throw new Error('relève attendue');
    // Claire change le responsable de A-4 à la main entre la relève et « Annuler ».
    const it = f.st.items.get('r')!;
    it.fields.responsable = 'Nina';
    it.rev += 1;
    const u = await writes.undoHandover!(f.call, r.undo);
    // Même annulation que celle d'un scénario appliqué (`undoScenario`, l4-3) : mêmes phrases.
    expect(u.restored).toEqual(['A-3 (École Ferry)', 'A-7 (École Jaurès)']);
    expect(u.kept).toEqual([{ label: 'A-4 (École Ferry)', why: 'changé depuis' }]);
    expect(u.text).toBe('Remis comme avant : A-3 (École Ferry), A-7 (École Jaurès). Gardés : A-4 (École Ferry) (changé depuis).');
    expect(f.st.items.get('b')!.fields.responsable).toBe('Paul');
    expect(f.st.items.get('r')!.fields.responsable).toBe('Nina');
  });

  it('« Copier » : un message par projet, avec ce projet ; copie en échec dite, rien d’envoyé', async () => {
    const f = fake();
    const ok = await writes.copyHandoverMessage!(f.call, { projectId: 'pf', projectName: 'École Ferry', text: 'Bonjour' });
    expect(ok).toEqual({ ok: true, text: 'Message pour « École Ferry » copié : collez-le dans votre messagerie. Rien n’a été envoyé.' });
    expect(f.calls).toEqual([['communications.copy', { projectId: 'pf', text: 'Bonjour' }]]);
    const g = fake({ failCopy: true });
    const ko = await writes.copyHandoverMessage!(g.call, { projectId: 'pf', projectName: 'École Ferry', text: 'Bonjour' });
    expect(ko).toEqual({ ok: false, text: 'Message pour « École Ferry » non copié (presse-papiers indisponible). Sélectionnez le texte et copiez-le à la main ; rien n’a été envoyé.' });
  });
});

describe('mandat-l4-5 — lecture : seuls les projets et éléments lus', () => {
  const def = simpleMethod;
  const it_ = (id: string, ref: string, fields: Record<string, unknown>): Item => ({ id, projectId: 'pf', typeKey: 'action', ref, title: ref, state: 'a_faire', fields, rev: 1, deletedAt: null }) as unknown as Item;
  const proj = (id: string, name: string, status = 'active') => ({ id, name, status, counts: {} }) as unknown as Project;

  it('un projet non lu (droit absent) n’est ni appelé plus loin, ni nommé, ni compté ; un projet en échec est compté sans être nommé', async () => {
    expect(typeof load.loadHandover).toBe('function');
    const reads = {
      projects: async () => [proj('pf', 'École Ferry'), proj('ps', 'Secret'), proj('pe', 'En panne'), proj('pc', 'Ancien site', 'closed')],
      project: async (id: string) => (id === 'ps' ? null : id === 'pe' ? Promise.reject(new Error('coupure')) : { project: proj(id, id === 'pf' ? 'École Ferry' : 'Ancien site', id === 'pc' ? 'closed' : 'active'), def }),
      items: async (id: string) => (id === 'pf' ? [it_('b', 'A-3', { responsable: 'Paul' })] : [it_('z', 'A-9', { responsable: 'Paul' })]),
      resources: async () => null,
    };
    const r = await load.loadHandover!(reads as never, 'Paul');
    if (r.kind !== 'ok') throw new Error('lecture attendue');
    expect(r.partial).toBe(0);
    expect(r.plan.candidates.map((c) => c.ref)).toEqual(['A-3']);
    expect(r.plan.skipped.map((s) => s.projectName)).toEqual(['Ancien site']);
    expect(r.failed).toBe(1);
    expect(JSON.stringify(r)).not.toContain('Secret');
    expect(JSON.stringify(r)).not.toContain('En panne');
    expect(load.failedText!(r.failed)).toBe('1 projet ne s’est pas lu : ses actions ne sont pas listées.');
  });

  it('projet lu seulement en partie (droit « selon l’élément ») : compté, jamais nommé, ses éléments jamais lus ni comptés', async () => {
    const asked: string[] = [];
    const reads = {
      projects: async () => [proj('pf', 'École Ferry'), proj('pp', 'Partielle'), proj('pq', 'Éléments partiels')],
      project: async (id: string) => (id === 'pp' ? 'partial' : { project: proj(id, id === 'pf' ? 'École Ferry' : 'Éléments partiels'), def }),
      items: async (id: string) => {
        asked.push(id);
        return id === 'pq' ? 'partial' : [it_('b', 'A-3', { responsable: 'Paul' })];
      },
      resources: async () => null,
    };
    const r = await load.loadHandover!(reads as never, 'Paul');
    if (r.kind !== 'ok') throw new Error('lecture attendue');
    expect(r.partial).toBe(2);
    expect(r.failed).toBe(0);
    expect(asked).toEqual(['pf', 'pq']);
    expect(r.plan.candidates.map((c) => c.projectName)).toEqual(['École Ferry']);
    expect(JSON.stringify(r)).not.toContain('Partielle');
    expect(JSON.stringify(r)).not.toContain('Éléments partiels');
    expect(load.partialText!(2)).toBe('2 projets que vous ne lisez qu’en partie ne sont pas listés : leurs actions ne sont pas proposées.');
    expect(load.partialText!(0)).toBeNull();
  });

  it('liste des projets illisible : la lecture échoue, dite', async () => {
    const r = await load.loadHandover!({ projects: async () => null, project: async () => null, items: async () => null, resources: async () => null } as never, 'Paul');
    expect(r.kind).toBe('failed');
  });
});

describe('mandat-l4-5 — fenêtre de relève', () => {
  it('nom hors de la liste des personnes : permis, mais signalé ; liste illisible : saisie libre avec avertissement', () => {
    expect(typeof dialog.replacementWarning).toBe('function');
    const choices = [{ name: 'Marie Martin', accountId: null }];
    expect(dialog.replacementWarning!('Marie Martin', 'Paul', choices, false)).toBeNull();
    expect(dialog.replacementWarning!('Marie Martinez', 'Paul', choices, false)).toBe(
      '« Marie Martinez » n’est pas dans la liste des personnes : la relève l’écrira tel quel. Vérifiez le nom ou ajoutez la personne à la liste.',
    );
    expect(dialog.replacementWarning!('Marie Martin', 'Paul', [], true)).toBe('La liste des personnes ne se lit pas : saisie libre. Vérifiez le nom avant de réaffecter.');
  });

  it('une relève complétée (action refusée puis réaffectée) garde un seul « Annuler » pour tout ; une autre personne attend l’annulation', () => {
    const planOf = (cs: HandoverCandidate[]) => ({ person: 'Paul', candidates: cs, review: [], close: [], skipped: [], parts: [] });
    const step = (itemId: string) => ({ kind: 'dates' as const, itemId, written: { responsable: 'Marie Martin' }, before: { responsable: 'Paul' } });
    const first = { plan: planOf([baies, fibre]), from: 'Paul', to: 'Marie Martin', written: [baies], refused: [{ candidate: fibre, why: core!.REFUSED_STALE }], undo: { steps: [step('b')], labels: { b: 'A-3 (École Ferry)' } } };
    const second = { plan: planOf([fibre]), from: 'Paul', to: 'Marie Martin', written: [fibre], refused: [], undo: { steps: [step('f')], labels: { f: 'A-7 (École Jaurès)' } } };
    const m = dialog.mergeDone!(first, second);
    expect(m.written.map((c) => c.ref)).toEqual(['A-3', 'A-7']);
    expect(m.refused).toEqual([]);
    expect(m.undo!.steps.map((x) => x.itemId)).toEqual(['b', 'f']);
    expect(m.undo!.labels).toEqual({ b: 'A-3 (École Ferry)', f: 'A-7 (École Jaurès)' });
    expect(m.plan.candidates.map((c) => c.itemId)).toEqual(['b', 'f']);
    expect(dialog.mergeDone!(null, second)).toBe(second);
    expect(dialog.otherReplacement!('Marie Martin')).toBe('Rien n’est écrit : la relève par Marie Martin peut encore être annulée. Reprenez par Marie Martin, ou annulez d’abord cette relève.');
  });

  it('C2 : une action décochée par la personne ne se recoche jamais à une relecture (A-4 décochée, A-7 refusée, liste relue)', () => {
    expect(typeof dialog.checkedAfterReload).toBe('function');
    // Claire décoche A-4 ; « Réaffecter » écrit A-3, refuse A-7 ; la liste relue propose A-4 et A-7 (A-3 n'est plus à Paul).
    const unchecked = new Set(['r']);
    const afterReassign = dialog.checkedAfterReload!([recette, fibre], unchecked);
    expect([...afterReassign]).toEqual(['f']);
    // Après « Annuler », A-3 revient cochée, A-4 reste décochée.
    expect([...dialog.checkedAfterReload!([baies, recette, fibre], unchecked)]).toEqual(['b', 'f']);
    // Autre personne choisie : l'ensemble est remis à zéro (nouvel ensemble vide), tout est coché.
    expect([...dialog.checkedAfterReload!([baies, recette], new Set())]).toEqual(['b', 'r']);
  });

  it('`people.list` illisible (refus ou panne) : saisie libre, l’avertissement est affiché sous « Reprise par »', async () => {
    const failing = await load.loadPeopleNames!(async () => {
      throw new Error('coupure');
    });
    const refused = await load.loadPeopleNames!(async () => null);
    expect(failing).toBeNull();
    expect(refused).toBeNull();
    // La fenêtre lit « liste illisible » quand les noms valent `null` (`names === null`).
    expect(dialog.replacementWarning!('Marie Martin', 'Paul', [], failing === null)).toBe(dialog.PEOPLE_UNREAD);
    const ok = await load.loadPeopleNames!(async () => ({ people: [{ id: 'm', name: 'Marie Martin', accountId: null, aliases: [], me: false }], distinct: [] }));
    expect(ok).toEqual(['Marie Martin']);
  });

  it('compte rendu : réaffectées « reprise par Marie Martin », refusées et pourquoi', () => {
    const html = renderToStaticMarkup(
      createElement(dialog.HandoverOutcomeView!, {
        to: 'Marie Martin',
        written: [baies],
        refused: [{ candidate: fibre, why: core!.REFUSED_STALE }],
      }),
    );
    expect(html).toContain('data-handover="repris"');
    expect(html).toContain('A-3 Titre A-3 (École Ferry) : reprise par Marie Martin');
    expect(html).toContain(`A-7 Titre A-7 (École Jaurès) : refusée — ${core!.REFUSED_STALE}`);
  });
});
