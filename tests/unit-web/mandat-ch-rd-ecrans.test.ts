/**
 * Mandat D-288, tranche CH-RD (D-293 Q27) — écrans des réserves suivies (rendu react-dom/server, `useQuery` simulé) :
 * - fenêtre « Suivre ces réserves ? » préremplie et modifiable ; ligne déjà suivie décochée et non modifiable ; aucun appel au
 *   rendu (droits lus à l'ouverture seulement) ; « Ne rien suivre » : zéro appel ;
 * - déroulé `ReserveFollowRun` : rien avant confirmation, ordre réserve → action → lien, verrou, panne et reprise sans recréation,
 *   « Relier à nouveau », « Annuler » qui garde un élément modifié depuis (avec son lien) ;
 * - PhasesTab : fenêtre d'office seulement si la méthode est éligible, sinon l'avis ; résumé « Réserves suivies » et bouton ;
 *   projet en lecture : aucun bouton ; clôture : la phrase du projet clôturé.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Link, MilestoneDecision, PhaseOverview, Project } from '../../src/core/contracts/entities';
import { ApiError } from '../../src/renderer/api/client';
import { decisionOrigin, followTypes, LIBRARY_FOLLOWABLE_HINT, NO_RESERVE_TYPE } from '../../src/core/quality/reserve-follow';
import type { FollowCall } from '../../src/renderer/components/reserve-follow';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';

const state = vi.hoisted(() => ({
  overview: null as unknown,
  closure: null as unknown,
  links: undefined as unknown,
  calls: [] as string[],
  decisions: [] as string[],
  captured: [] as { footer: ReactNode; onClose: () => void }[],
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const src = String(fetcher);
    if (src.includes('closureOverview')) return { data: state.closure, error: null, loading: false };
    if (src.includes('phases.overview')) return { data: state.overview, error: null, loading: false };
    if (src.includes('links.list')) return { data: state.links, error: null, loading: false };
    return { data: undefined, error: null, loading: true };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: vi.fn(async (m: string) => {
    state.calls.push(m);
    return null;
  }),
  callFor: vi.fn(async (_a: unknown, m: string) => {
    state.calls.push(m);
    return null;
  }),
}));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  decisionFor: async (m: string) => {
    state.decisions.push(m);
    return { permission: 'yes', account: undefined };
  },
}));
vi.mock('../../src/renderer/components/pilot-rights', async (orig) => ({ ...(await orig<object>()), usePilotRights: () => (m: string) => m !== 'nothing' }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));
vi.mock('../../src/renderer/components/people-context', async (orig) => ({ ...(await orig<object>()), usePeople: () => null }));
vi.mock('../../src/renderer/components/ui', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    // Fenêtre : rendue en ligne, pied capturé pour jouer ses boutons.
    Modal: (p: { title: string; footer?: ReactNode; children: ReactNode; onClose: () => void }) => {
      state.captured.push({ footer: p.footer, onClose: p.onClose });
      return createElement('div', { role: 'dialog', 'aria-label': p.title }, p.children, p.footer);
    },
  };
});

const rf = await import('../../src/renderer/components/reserve-follow');
const { PhasesTab } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel } = await import('../../src/renderer/features/projects/ClosurePanel');
const { RecetteTab } = await import('../../src/renderer/features/quality/RecetteTab');

const def = methodeSuivi();
const types = followTypes(def);
if (!types.ok) throw new Error(types.reason);
const decision = (over: Partial<MilestoneDecision> = {}): MilestoneDecision => ({
  id: 'd1',
  projectId: 'p1',
  phaseKey: 'exigences',
  pointKey: 'go_mep',
  kind: 'approved_with_reserves',
  comment: null,
  reserves: '- Former les agents\n- Corriger le libellé\n- Mettre à jour la doc',
  checks: [],
  decidedBy: 'Claire Martin',
  decidedAt: '2026-12-08T12:32:05.000Z',
  ...over,
});
const origin = decisionOrigin(decision(), 'point « Go MEP » de l’étape « Exigences »');
const followedReserve = (state = 'ouverte') => item('r1', 'reserve', state, { description: origin }, { ref: 'RS-1', title: 'Former les agents' });

/** Boutons d'un arbre d'éléments (pied de fenêtre). */
function buttons(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode }>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out));
  else if (isValidElement(node)) {
    const el = node as ReactElement<{ onClick?: () => void; children?: ReactNode }>;
    if (el.props.onClick) out.push(el);
    buttons(el.props.children, out);
  }
  return out;
}
const text = (n: ReactNode): string =>
  Array.isArray(n)
    ? n.map(text).join('')
    : isValidElement(n)
      ? text((n.props as { children?: ReactNode }).children)
      : n == null || n === false
        ? ''
        : String(n);

beforeEach(() => {
  state.calls = [];
  state.decisions = [];
  state.captured = [];
});

describe('fenêtre « Suivre ces réserves ? »', () => {
  const props = (over: Partial<Parameters<typeof rf.ReserveFollowDialog>[0]> = {}) => ({
    projectId: 'p1',
    decision: decision(),
    place: 'point « Go MEP » de l’étape « Exigences »',
    origin,
    reserveType: types.reserveType,
    actionTypes: types.actionTypes,
    followed: [],
    onClose: () => undefined,
    ...over,
  });

  it('préremplie, modifiable ; aucun appel au rendu (droits lus à l’ouverture, pas pendant le rendu)', () => {
    const html = renderToStaticMarkup(createElement(rf.ReserveFollowDialog, props()));
    expect(html).toContain('value="Former les agents"');
    expect(html).toContain('value="Corriger le libellé"');
    expect(html).toContain('value="Mettre à jour la doc"');
    expect(html).not.toContain('readOnly');
    expect((html.match(/type="checkbox" aria-label="Suivre la réserve \d" checked=""/g) ?? []).length).toBe(3);
    expect(html).toContain('Ne rien suivre');
    expect(html).toContain('Lecture de vos droits…');
    expect(state.calls).toEqual([]);
    expect(state.decisions).toEqual([]);
  });

  it('ligne déjà suivie : décochée, non modifiable, dite', () => {
    const f = [{ item: followedReserve(), status: 'open' as const, description: origin }];
    const html = renderToStaticMarkup(createElement(rf.ReserveFollowDialog, props({ followed: f })));
    expect(html).toMatch(/data-followed="RS-1"><input type="checkbox" aria-label="Suivre la réserve 1" disabled=""/);
    expect(html).toMatch(/aria-label="Réserve 1" maxLength="5000" readOnly="" value="Former les agents"/);
    expect(html).toContain('déjà suivie (RS-1)');
  });

  it('« Ne rien suivre » : la fenêtre se ferme, zéro appel', () => {
    const onClose = vi.fn();
    renderToStaticMarkup(createElement(rf.ReserveFollowDialog, props({ onClose })));
    const nothing = buttons(state.captured.at(-1)!.footer).find((b) => text(b.props.children) === 'Ne rien suivre')!;
    nothing.props.onClick!();
    state.captured.at(-1)!.onClose();
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(state.calls).toEqual([]);
    expect(state.decisions).toEqual([]);
  });

  it('vue : bouton « Suivre les N réserves » selon les lignes cochées ; sans droit, la phrase et aucun bouton', () => {
    const view = (over: Partial<Parameters<typeof rf.ReserveFollowView>[0]>) =>
      renderToStaticMarkup(
        createElement(rf.ReserveFollowView, {
          place: 'x',
          decision: decision(),
          lines: rf.draftLines(decision().reserves!, []).lines,
          dropped: 0,
          actionTypes: types.actionTypes,
          actionTypeKey: 'action',
          rights: { create: 'yes', link: 'yes', remove: 'yes', unlink: 'yes', account: undefined },
          snapshot: { phase: 'idle', rows: [], failed: null, undo: null },
          busy: false,
          onLine: () => undefined,
          onActionType: () => undefined,
          onFollow: () => undefined,
          onNothing: () => undefined,
          onResume: () => undefined,
          onUndo: () => undefined,
          onClose: () => undefined,
          ...over,
        }),
      );
    expect(view({})).toContain('Suivre les 3 réserves');
    const lines = rf.draftLines(decision().reserves!, []).lines;
    lines[1]!.checked = false;
    lines[2]!.checked = false;
    expect(view({ lines })).toContain('>Suivre la réserve<');
    const none = view({ rights: { create: 'no', link: 'yes', remove: 'no', unlink: 'no', account: undefined } });
    expect(none).toContain(rf.NO_FOLLOW_RIGHT);
    expect(none).not.toContain('Suivre les 3 réserves');
    expect(view({ rights: { create: 'partial', link: 'yes', remove: 'no', unlink: 'no', account: undefined } })).toContain('Suivre les 3 réserves');
    expect(view({ rights: { create: 'no', link: 'no', remove: 'no', unlink: 'no', account: undefined, error: 'Base fermée.' } })).toContain(
      'Vos droits n’ont pas pu être lus (Base fermée.) : les réserves restent en texte.',
    );
    const many = rf.draftLines(Array.from({ length: 22 }, (_, i) => `R${i}`).join('\n'), []);
    expect(view({ lines: many.lines, dropped: many.dropped })).toContain('2 lignes de plus ne sont pas proposées (20 au plus)');
  });
});

describe('déroulé ReserveFollowRun', () => {
  let seq = 0;
  type Fake = { calls: { m: string; p: Record<string, unknown> }[]; fail: Record<string, ApiError | undefined>; items: Map<string, Item> };
  /** Faux noyau : `items.get` rend l'élément tel qu'il est (révision changée par l'essai pour une modification). */
  const fake = (): Fake & { call: FollowCall } => {
    const f: Fake = { calls: [], fail: {}, items: new Map() };
    const call = (async (m: string, p: Record<string, unknown>) => {
      f.calls.push({ m, p });
      const e = f.fail[m];
      if (e) {
        f.fail[m] = undefined;
        throw e;
      }
      seq += 1;
      if (m === 'items.create') {
        const it = {
          id: `i${seq}`,
          ref: p.typeKey === 'reserve' ? `RS-${seq}` : `A-${seq}`,
          rev: 1,
          typeKey: p.typeKey,
          title: p.title,
          fields: p.fields,
          deletedAt: null,
        } as unknown as Item;
        f.items.set(it.id, it);
        return it;
      }
      if (m === 'items.get') return f.items.get(String(p.id));
      if (m === 'links.create') return { id: `l${seq}`, fromId: p.fromId, toId: p.toId, kind: p.kind } as unknown as Link;
      return {} as never;
    }) as FollowCall;
    return Object.assign(f, { call });
  };
  const input = (lines = ['Former les agents', 'Corriger le libellé']) => ({
    projectId: 'p1',
    reserveType: types.reserveType,
    actionType: types.actionTypes[0]!,
    origin,
    lines,
  });

  it('rien avant confirmation ; puis réserve → action → lien, pour chaque ligne, dans l’ordre', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    expect(f.calls).toEqual([]);
    const s = await run.create(input());
    expect(s.phase).toBe('done');
    expect(f.calls.map((c) => [c.m, c.p.typeKey ?? c.p.kind])).toEqual([
      ['items.create', 'reserve'],
      ['items.create', 'action'],
      ['links.create', 'relates'],
      ['items.create', 'reserve'],
      ['items.create', 'action'],
      ['links.create', 'relates'],
    ]);
    // Aucun état choisi, ni personne ni échéance ; lien action → réserve ; provenance dans les deux descriptions.
    for (const c of f.calls.filter((x) => x.m === 'items.create')) {
      expect(Object.keys(c.p).sort()).toEqual(['fields', 'projectId', 'title', 'typeKey']);
      expect(String((c.p.fields as Record<string, string>).description)).toContain(origin);
    }
    const r1 = s.rows[0]!.reserve!;
    const a1 = s.rows[0]!.action!;
    expect(f.calls[2]!.p).toMatchObject({ fromId: a1.id, toId: r1.id, kind: 'relates' });
    expect(a1.title).toBe('Lever la réserve : Former les agents');
    expect(String(a1.fields.description)).toContain(`Action pour lever la réserve ${r1.ref} « Former les agents ».`);
  });

  it('verrou : un second clic rend la même promesse (aucun second élément)', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    const a = run.create(input(['Une']));
    const b = run.create(input(['Une']));
    expect(b).toBe(a);
    await a;
    await run.create(input(['Une']));
    expect(f.calls.filter((c) => c.m === 'items.create')).toHaveLength(2);
  });

  it('panne de la 2e action : arrêt et phrase ; « Reprendre » ne recrée ni la réserve ni la première ligne', async () => {
    const f = fake();
    let n = 0;
    const call = (async (m: string, p: unknown) => {
      if (m === 'items.create' && ++n === 4) throw new ApiError('FORBIDDEN', 'Droit refusé pour ce type.');
      return (f.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
    }) as FollowCall;
    const run2 = new rf.ReserveFollowRun(call);
    let s = await run2.create(input());
    expect(s.phase).toBe('stopped');
    expect(s.failed).toMatchObject({ index: 1, step: 'action', error: 'Droit refusé pour ce type.' });
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: s, canUndo: true, busy: false, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).toContain('1 réserve suivie ; « Corriger le libellé » n’a pas abouti : Droit refusé pour ce type.');
    expect(html).toContain('>Reprendre<');
    const before = f.calls.length;
    s = await run2.resume();
    expect(s.phase).toBe('done');
    expect(f.calls.slice(before).map((c) => [c.m, c.p && (c.p as { typeKey?: string }).typeKey])).toEqual([
      ['items.create', 'action'],
      ['links.create', undefined],
    ]);
  });

  it('lien en panne : « Relier à nouveau » pose seulement le lien manquant', async () => {
    const f = fake();
    f.fail['links.create'] = new ApiError('FORBIDDEN', 'Liens refusés.');
    const run = new rf.ReserveFollowRun(f.call);
    let s = await run.create(input(['Une']));
    expect(s.failed?.step).toBe('link');
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: s, canUndo: false, busy: false, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).toContain('Relier à nouveau');
    expect(html).toContain('sont créées, sans lien');
    s = await run.resume();
    expect(s.phase).toBe('done');
    expect(f.calls.map((c) => c.m)).toEqual(['items.create', 'items.create', 'links.create', 'links.create']);
  });

  it('« Annuler » : relecture, puis actions et réserves à la corbeille (révision de création), puis liens ; une action modifiée garde sa paire', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    const done = await run.create(input());
    const [r1, a1, r2, a2] = [done.rows[0]!.reserve!, done.rows[0]!.action!, done.rows[1]!.reserve!, done.rows[1]!.action!];
    f.items.set(a2.id, { ...a2, rev: 2 });
    f.calls = [];
    const s = await run.undo();
    expect(s.phase).toBe('undone');
    expect(f.calls.map((c) => [c.m, c.p.id, c.p.rev])).toEqual([
      ['items.get', a1.id, undefined],
      ['items.get', r1.id, undefined],
      ['items.delete', a1.id, 1],
      ['items.delete', r1.id, 1],
      ['items.get', a2.id, undefined],
      ['links.delete', done.rows[0]!.link!.id, undefined],
    ]);
    expect(s.undo!.kept.map((k) => k.why)).toEqual([rf.keptPair(r2, a2, a2)]);
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: s, canUndo: true, busy: false, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).toContain('2 éléments mis à la corbeille (restaurables)');
    expect(html).toContain('1 lien retiré');
    expect(html).toContain(`${r2.ref} et ${a2.ref} gardées : ${a2.ref} a été modifiée depuis, la paire reste avec son lien.`);
  });

  it('« Reprendre » n’est plus offert dès qu’une annulation a commencé', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    f.fail['links.create'] = new ApiError('INTERNAL', 'Coupure.');
    let s = await run.create(input(['Une', 'Deux']));
    expect(s.phase).toBe('stopped');
    f.fail['items.delete'] = new ApiError('INTERNAL', 'Coupure.');
    s = await run.undo();
    expect(s.phase).toBe('stopped');
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: s, canUndo: true, busy: false, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).not.toContain('Relier à nouveau');
    expect(html).not.toContain('Reprendre');
    expect(html).toContain('>Annuler<');
    const before = f.calls.length;
    await run.resume();
    expect(f.calls.length).toBe(before);
  });

  it('pendant les écritures : un compte rendu « en cours » (jamais une alerte) ; la fenêtre ne se ferme pas', async () => {
    let release: () => void = () => undefined;
    const call = ((_m: string, p: Record<string, unknown>) =>
      new Promise((resolve) => {
        release = () => resolve({ id: 'x1', ref: 'RS-9', rev: 1, typeKey: p.typeKey, title: p.title, fields: p.fields });
      })) as unknown as FollowCall;
    const run = new rf.ReserveFollowRun(call);
    const pending = run.create(input(['Une']));
    expect(run.snapshot.phase).toBe('running');
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: run.snapshot, canUndo: true, busy: true, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('Enregistrement en cours : aucune réserve suivie sur 1.');
    expect(html).not.toContain('role="alert"');
    // Fenêtre rouverte sur ce déroulé (gardé par l'écran) : la croix et Échap ne la ferment pas.
    const onClose = vi.fn();
    rf.keepRun('p1', 'd1', { run, lines: rf.draftLines('Une', []).lines, actionTypeKey: 'action' });
    renderToStaticMarkup(
      createElement(rf.ReserveFollowDialog, {
        projectId: 'p1',
        decision: decision(),
        place: 'x',
        origin,
        reserveType: types.reserveType,
        actionTypes: types.actionTypes,
        followed: [],
        onClose,
      }),
    );
    state.captured.at(-1)!.onClose();
    expect(onClose).not.toHaveBeenCalled();
    release();
    void pending;
  });

  it('panne, écran démonté puis remonté (autre onglet, ou autre écran) : bouton gardé, fenêtre rouverte sur « Reprendre »', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    const d = decision({ id: 'd-remonte', reserves: 'Une' });
    // La fenêtre a écrit : déroulé gardé (comme `ReserveFollowDialog` le fait au premier geste) ; l'action de « Une » échoue.
    rf.keepRun('p1', d.id, { run, lines: rf.draftLines('Une', []).lines, actionTypeKey: 'action' });
    let n = 0;
    (run as unknown as { call: unknown }).call = (async (m: string, p: unknown) => {
      if (m === 'items.create' && ++n === 2) throw new ApiError('INTERNAL', 'Coupure.');
      return (f.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
    }) as unknown;
    const s = await run.create({ ...input(['Une']), origin: decisionOrigin(d, 'x') });
    expect(s.failed?.step).toBe('action');
    const reserve = { ...s.rows[0]!.reserve!, projectId: 'p1', state: 'ouverte', fields: s.rows[0]!.reserve!.fields } as Item;
    // Nouvel écran (nouveau montage de PhasesTab) : la ligne est « déjà suivie » par la réserve créée, mais le déroulé inachevé garde le bouton.
    state.overview = { phases: [], current: null, milestoneLabel: null, checks: [], canApprove: false, derogable: false, decisions: [d], points: [] };
    const tab = renderToStaticMarkup(
      createElement(PhasesTab, {
        ctx: { method: { definition: def }, project: { id: 'p1', status: 'active', rev: 1 } as Project, items: [reserve], openItem: () => undefined } as never,
      }),
    );
    expect(tab).toContain('Suivre ces réserves…');
    const html = renderToStaticMarkup(
      createElement(rf.ReserveFollowDialog, {
        projectId: 'p1',
        decision: d,
        place: 'x',
        origin,
        reserveType: types.reserveType,
        actionTypes: types.actionTypes,
        followed: [],
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('« Une » n’a pas abouti : Coupure.');
    expect(html).toContain('>Reprendre<');
    expect(html).not.toContain('Suivre la réserve<');
  });

  it('« Annuler » refusé autrement que par une modification : compte rendu, « Annuler » reste offert ; le nouvel essai ne rejoue pas ce qui est retiré', async () => {
    const f = fake();
    const run = new rf.ReserveFollowRun(f.call);
    const done = await run.create(input(['Une']));
    let refuse = true;
    (run as unknown as { call: unknown }).call = (async (m: string, p: { id?: string }) => {
      if (m === 'items.delete' && p.id === done.rows[0]!.reserve!.id && refuse) throw new ApiError('FORBIDDEN', 'Refusé.');
      return (f.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
    }) as unknown;
    f.calls = [];
    let s = await run.undo();
    expect(s.phase).toBe('done');
    const html = renderToStaticMarkup(
      createElement(rf.FollowOutcome, { snapshot: s, canUndo: true, busy: false, onResume: () => undefined, onUndo: () => undefined }),
    );
    expect(html).toContain('non retirée : Refusé.');
    expect(html).toContain('>Annuler<');
    refuse = false;
    f.calls = [];
    s = await run.undo();
    expect(s.phase).toBe('undone');
    expect(f.calls.map((c) => [c.m, c.p.id])).toEqual([
      ['items.delete', done.rows[0]!.reserve!.id],
      ['links.delete', done.rows[0]!.link!.id],
    ]);
    expect(s.undo).toMatchObject({ removedLinks: 1, kept: [] });
    expect(s.undo!.removed).toHaveLength(2);
  });

  it('« Annuler » n’est offert qu’avec les droits de retirer', async () => {
    const f = fake();
    const s = await new rf.ReserveFollowRun(f.call).create(input(['Une']));
    const html = (canUndo: boolean) =>
      renderToStaticMarkup(createElement(rf.FollowOutcome, { snapshot: s, canUndo, busy: false, onResume: () => undefined, onUndo: () => undefined }));
    expect(html(true)).toContain('>Annuler<');
    expect(html(false)).not.toContain('Annuler');
    expect(html(true)).toMatch(/1 réserve suivie : RS-\d+, reliée à son action au tableau \(A-\d+\)/);
  });
});

describe('PhasesTab, clôture : ouverture d’office, résumé, lecture seule', () => {
  const overview = (decisions: MilestoneDecision[]): PhaseOverview =>
    ({
      phases: [{ key: 'exigences', label: 'Exigences', status: 'active', enteredAt: null, exitedAt: null, plannedEnd: null }],
      current: 'exigences',
      milestoneLabel: 'Validation des exigences',
      checks: [],
      canApprove: true,
      derogable: false,
      decisions,
      points: [],
    }) as unknown as PhaseOverview;
  const ctx = (project: Partial<Project> = {}, items: Item[] = [], method = def) =>
    ({ method: { definition: method }, project: { id: 'p1', status: 'active', rev: 1, ...project } as Project, items, openItem: () => undefined }) as never;

  it('après « Validé avec réserves » : fenêtre d’office si la méthode est éligible ; sinon l’avis ; autre nature : rien', () => {
    const d = decision();
    const at = { phaseKey: 'exigences', pointKey: 'go_mep', kind: 'approved_with_reserves' as const };
    expect(rf.followAfterDecision({ def, writable: true, items: [], decisions: [d], at })).toEqual({ open: d });
    expect(rf.followAfterDecision({ def: methodeRecette('k', null), writable: true, items: [], decisions: [d], at })).toEqual({ notice: NO_RESERVE_TYPE });
    expect(rf.followAfterDecision({ def, writable: true, items: [], decisions: [d], at: { ...at, kind: 'approved' } })).toBeNull();
    expect(rf.followAfterDecision({ def, writable: false, items: [], decisions: [d], at })).toBeNull();
    // Tout est déjà suivi : rien ne s'ouvre.
    const all = ['Former les agents', 'Corriger le libellé', 'Mettre à jour la doc'].map((t, i) =>
      item(`r${i}`, 'reserve', 'ouverte', { description: origin }, { ref: `RS-${i}`, title: t }),
    );
    expect(rf.followAfterDecision({ def, writable: true, items: all, decisions: [d], at })).toBeNull();
  });

  it('historique : « Réserves suivies : RS-1 (ouverte) » et « Suivre ces réserves… » ; rien lu au rendu', () => {
    state.overview = overview([decision()]);
    const html = renderToStaticMarkup(createElement(PhasesTab, { ctx: ctx({}, [followedReserve()]) }));
    expect(html).toContain('Réserves suivies');
    expect(html).toMatch(/RS-1<\/button> \(ouverte\)/);
    expect(html).toContain('Suivre ces réserves…');
    expect(html).toContain('point « Go MEP » de l’étape « Exigences »');
    expect(state.decisions).toEqual([]);
    expect(state.calls).toEqual([]);
  });

  it('projet en lecture : aucun bouton ; méthode non éligible : aucun résumé', () => {
    state.overview = overview([decision()]);
    expect(renderToStaticMarkup(createElement(PhasesTab, { ctx: ctx({ status: 'archived' }, [followedReserve()]) }))).not.toContain('Suivre ces réserves');
    const other = renderToStaticMarkup(createElement(PhasesTab, { ctx: ctx({}, [], methodeRecette('k', null)) }));
    expect(other).not.toContain('Suivre ces réserves');
    expect(other).not.toContain('Réserves suivies');
  });

  it('Recette : réserves suivies avec leurs actions reliées, bouton ; la phrase « créez une réserve » est remplacée', () => {
    state.overview = overview([decision()]);
    const r1 = followedReserve();
    const a1 = item('a1', 'action', 'a_faire', {}, { ref: 'A-7', title: 'Lever la réserve : Former les agents' });
    state.links = [{ id: 'l1', projectId: 'p1', fromId: 'a1', toId: 'r1', kind: 'relates', createdAt: '', createdBy: 'Claire' }];
    const html = renderToStaticMarkup(createElement(RecetteTab, { ctx: ctx({}, [r1, a1]) }));
    expect(html).toContain('Réserves des décisions de jalon');
    expect(html).not.toContain('Pour suivre une de ces réserves jusqu’à sa levée, créez une réserve.');
    expect(html).toContain('« Suivre ces réserves… » fait de chaque ligne une réserve suivie');
    expect(html).toMatch(/RS-1<\/button> \(ouverte\) — 1 action : <span><button[^>]*>A-7<\/button>/);
    expect(html).toContain('Suivre ces réserves…');
    expect(state.decisions).toEqual([]);
    const other = renderToStaticMarkup(createElement(RecetteTab, { ctx: ctx({}, [], methodeSuivi('k', { description: false })) }));
    expect(other).toContain('Le type « Réserve » n’a pas de champ de description');
    expect(other).not.toContain('Suivre ces réserves…');
    state.links = undefined;
  });

  it('clôture avec réserves : projet clôturé, la phrase ; rouvert, le bouton', () => {
    const closing = decision({ id: 'c1', phaseKey: null, pointKey: null });
    state.closure = { decisions: [closing], checks: [], canClose: true, derogable: false, phasesComplete: true };
    const closed = renderToStaticMarkup(
      createElement(ClosurePanel, { ctx: ctx({ status: 'closed' }), project: { id: 'p1', status: 'closed', rev: 2 } as Project }),
    );
    expect(closed).toContain(rf.CLOSED_FOLLOW_NOTE);
    expect(closed).not.toContain('Suivre ces réserves');
    const reopened = renderToStaticMarkup(createElement(ClosurePanel, { ctx: ctx(), project: { id: 'p1', status: 'active', rev: 3 } as Project }));
    expect(reopened).toContain('Suivre ces réserves…');
    expect(reopened).not.toContain(rf.CLOSED_FOLLOW_NOTE);
  });
});

/* --------------------------------------------- Tranche CH-RD-M (D-294) : avis d'un projet existant, version éligible */

const lib = await import('../../src/core/methods/library');
const builtin = await import('../../src/core/methods/builtin');

describe('CH-RD-M : avis non modal d’une méthode non éligible', () => {
  const p130 = builtin.phasesMethod_1_3_0;
  const p140 = (builtin as unknown as Record<string, typeof p130>).phasesMethod_1_4_0!;
  const e220 = lib.etapes_2_2_0;
  const e230 = (lib as unknown as Record<string, typeof e220>).etapes_2_3_0!;
  type Row = { key: string; version: string; status: string };
  /** Lecteur simulé : liste donnée, définitions servies par clé@version ; les appels sont comptés. */
  const reader = (rows: Row[], defs: (typeof p130)[], fail = false) => {
    const calls: string[] = [];
    return {
      calls,
      read: {
        list: async () => {
          calls.push('methods.list');
          if (fail) throw new ApiError('FORBIDDEN', 'Lecture refusée.');
          return rows;
        },
        get: async (key: string, version: string) => {
          calls.push(`methods.get ${key}@${version}`);
          return defs.find((d) => d.key === key && d.version === version)!;
        },
      },
    };
  };

  it('version éligible publiée dans l’espace : la version, le type et le geste exact (« Fiche projet », « Examiner la migration vers 1.4.0 »)', async () => {
    const r = reader(
      [
        { key: 'builtin.phases', version: '1.4.0', status: 'published' },
        { key: 'builtin.phases', version: '1.3.0', status: 'published' },
        { key: 'builtin.phases', version: '1.0.0', status: 'published' },
        { key: 'builtin.simple', version: '1.6.0', status: 'published' },
      ],
      [p130, p140],
    );
    const hint = await rf.readUpgradeHint(p130, r.read);
    expect(hint).toBe(
      'La version 1.4.0 de cette méthode a un type « Réserve » : changez de version depuis la rubrique « Fiche projet », section « Version de la méthode », bouton « Examiner la migration vers 1.4.0 », pour suivre vos réserves.',
    );
    // Seules les versions plus récentes de la même clé sont lues.
    expect(r.calls).toEqual(['methods.list', 'methods.get builtin.phases@1.4.0']);
    const html = renderToStaticMarkup(createElement(rf.FollowNotice, { notice: NO_RESERVE_TYPE, hint, onClose: () => undefined }));
    expect(html).toContain('data-reserve-follow="avis"');
    expect(html).toContain(`Réserves non suivies une à une. ${NO_RESERVE_TYPE}`);
    expect(html).toContain('Examiner la migration vers 1.4.0');
    expect(html).toContain('Fermer l’avis');
  });

  it('bibliothèque seulement (version éligible non ajoutée à l’espace) : l’avis d’aujourd’hui, plus la phrase de l’administrateur', async () => {
    const r = reader([{ key: 'pret.etapes', version: '2.2.0', status: 'published' }], [e220]);
    const hint = await rf.readUpgradeHint(e220, r.read);
    expect(hint).toBe('Une version plus récente de cette méthode est fournie avec Project OS : l’administrateur peut l’ajouter depuis « Méthodes prêtes à l’emploi… ».');
    expect(r.calls).toEqual(['methods.list']);
    // Une version déjà dans l'espace mais dépréciée n'est pas une cible, et elle ne s'« ajoute » pas : rien de plus que l'avis.
    const dep = reader([{ key: 'pret.etapes', version: '2.3.0', status: 'deprecated' }], [e230]);
    expect(await rf.readUpgradeHint(e220, dep.read)).toBeNull();
    expect(dep.calls).toEqual(['methods.list']);
    // Une définition plus récente illisible : on ne sait pas, rien de plus que l'avis (jamais la phrase de la bibliothèque à tort).
    const broken = reader([{ key: 'pret.etapes', version: '2.3.0', status: 'published' }], []);
    broken.read.get = async () => {
      throw new ApiError('INTERNAL', 'Coupure simulée.');
    };
    expect(await rf.readUpgradeHint(e220, broken.read)).toBeNull();
    // Lecture refusée : la bibliothèque seule, sans erreur.
    const refused = reader([], [], true);
    expect(await rf.readUpgradeHint(e220, refused.read)).toBe(LIBRARY_FOLLOWABLE_HINT);
  });

  it('aucune version éligible (méthode d’espace) : l’avis d’aujourd’hui, inchangé', async () => {
    const own = methodeRecette('espace.recette', null);
    const r = reader([{ key: 'espace.recette', version: own.version, status: 'published' }], [own]);
    const hint = await rf.readUpgradeHint(own, r.read);
    expect(hint).toBeNull();
    const html = renderToStaticMarkup(createElement(rf.FollowNotice, { notice: NO_RESERVE_TYPE, hint, onClose: () => undefined }));
    expect(html).not.toContain('data-reserve-follow="version"');
    expect(text(rf.FollowNotice({ notice: NO_RESERVE_TYPE, hint: null, onClose: () => undefined }))).toBe(`Réserves non suivies une à une. ${NO_RESERVE_TYPE} Fermer l’avis`);
  });
});
