/**
 * Relecture du module Réunions, constat 12 : une proposition née en réunion nomme sa réunion et y mène ; réunion à la corbeille : c'est
 * dit, et la proposition peut être rejetée ici avec un motif. La conversation avec l'assistant IA garde la même ligne sans réunion.
 * Rendu statique (ni jsdom ni testing-library dans le dépôt) ; la lecture de la réunion est jouée par un faux client.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Project, Proposal } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { ASK_PROPOSAL_EXCERPT_PREFIX } from '../../src/core/providers/ask-proposals';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { takeRequestedMeeting } from '../../src/renderer/shell/menu/meeting-request';

const server = vi.hoisted(() => ({ asked: null as string | null, answers: {} as Record<string, unknown>, calls: [] as unknown[][] }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, params: unknown) => {
    server.asked = method;
    server.calls.push([method, params]);
    return Promise.resolve(server.answers[method]);
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (read: () => Promise<unknown>) => {
    server.asked = null;
    void read();
    return { data: server.asked ? server.answers[server.asked] : null, error: null, loading: false, status: 'ready', failed: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', async () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } };

const { ProposalRow, ProposalsTab, openSourceMeeting } = await import('../../src/renderer/features/projects/ProposalsTab');

const definition = BUILTIN_METHODS.filter((m) => m.key === 'builtin.simple').at(-1)!;
const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Point d’équipe', state: 'prevue', fields: { date_reunion: '2026-12-17' }, deletedAt: null, rev: 1 } as unknown as Item;
const trashed = { ...meeting, deletedAt: '2026-12-18T09:00:00.000Z' } as Item;
const proposal = (more: Partial<Proposal> = {}) =>
  ({
    id: 'q1',
    projectId: 'p1',
    kind: 'create',
    sourceKind: 'meeting',
    sourceId: 'm1',
    sourceExcerpt: null,
    sourceLabel: null,
    targetTypeKey: 'action',
    targetItemId: null,
    payload: { title: 'Relancer le fournisseur', fields: {} },
    status: 'pending',
    stale: false,
    createdAt: '2026-12-17T10:00:00.000Z',
    createdBy: 'Claire Martin',
    ...more,
  }) as unknown as Proposal;
const ctxOf = (items: Item[], project: Partial<Project> = {}) => {
  const shown: string[] = [];
  return { shown, ctx: { project: { id: 'p1', name: 'Refonte', status: 'active', ...project }, method: { definition }, items, showTab: (k: string) => void shown.push(k) } as never };
};
const tab = (p: Proposal, items: Item[], project?: Partial<Project>) => {
  server.answers['proposals.list'] = [p];
  return renderToStaticMarkup(createElement(ProposalsTab, { ctx: ctxOf(items, project).ctx }));
};

beforeEach(() => {
  server.answers = {};
  server.calls = [];
});

describe('proposition née en réunion', () => {
  it('la réunion est nommée (référence, titre, date) avec un bouton pour l’ouvrir', () => {
    const html = tab(proposal(), [meeting]);
    expect(html).toContain('R-1 « Point d’équipe », 17/12/2026');
    expect(html).toMatch(/<button[^>]*aria-label="Ouvrir la réunion R-1 — Relancer le fournisseur"[^>]*>Ouvrir la réunion<\/button>/);
    expect(html).toContain('À valider dans l’écran de la réunion.');
    expect(html).not.toContain('Rejeter');
    expect(server.calls.map(([m]) => m)).not.toContain('items.get');
  });

  it('le bouton demande cette réunion et montre l’onglet « Réunions »', () => {
    const { ctx, shown } = ctxOf([meeting]);
    openSourceMeeting(ctx, 'm1');
    expect(shown).toEqual(['meetings']);
    expect(takeRequestedMeeting('p1')).toBe('m1');
  });

  it('réunion à la corbeille : elle reste nommée, sans bouton pour l’ouvrir, et la proposition se rejette ici avec un motif', () => {
    server.answers['items.get'] = trashed;
    const html = tab(proposal(), []);
    expect(html).toContain('Propositions à valider (1)');
    expect(html).toContain('R-1 « Point d’équipe », 17/12/2026');
    expect(html).toContain('Cette réunion est à la corbeille.');
    expect(html).not.toContain('Ouvrir la réunion');
    expect(html).not.toContain('À valider dans l’écran de la réunion.');
    expect(html).not.toContain('Accepter');
    expect(html).toMatch(/<input[^>]*placeholder="Motif du rejet \(obligatoire\)"[^>]*required/);
    expect(html).toMatch(/<button[^>]*aria-label="Rejeter la proposition — Relancer le fournisseur"[^>]*disabled/);
  });

  it('réunion à la corbeille, projet clôturé ou sans droit sur les réunions : rien à faire ici', () => {
    server.answers['items.get'] = trashed;
    for (const project of [{ status: 'closed' as const }, { teamRights: { owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read'])) } as never }]) {
      const html = tab(proposal(), [], project);
      expect(html).toContain('Cette réunion est à la corbeille.');
      expect(html).not.toContain('Rejeter');
    }
  });

  it('réunion pas encore lue, ou proposition sans réunion : aucune réunion inventée', () => {
    expect(tab(proposal(), [])).not.toContain('corbeille');
    const html = tab(proposal({ sourceId: null }), []);
    expect(html).not.toContain('Ouvrir la réunion');
    expect(html).toContain('À valider dans l’écran de la réunion.');
  });

  it('modification proposée en réunion : la réunion est nommée, la validation reste ici', () => {
    const action = { id: 'a1', projectId: 'p1', typeKey: 'action', ref: 'A-1', title: 'Préparer', state: null, fields: {}, deletedAt: null, rev: 1 } as unknown as Item;
    const html = tab(proposal({ kind: 'update', targetItemId: 'a1', payload: { title: 'Préparer', fields: { priorite: 'haute' } } }), [meeting, action]);
    expect(html).toContain('R-1 « Point d’équipe »');
    expect(html).toContain('>Accepter<');
  });
});

describe('conversation avec l’assistant IA', () => {
  it('sans page de projet autour, la ligne se valide comme avant, sans réunion ni bouton pour l’ouvrir', () => {
    const p = proposal({ sourceKind: 'ai', sourceExcerpt: `${ASK_PROPOSAL_EXCERPT_PREFIX} : le délai approche` });
    const html = renderToStaticMarkup(createElement(ProposalRow, { p, ctx: { project: { id: 'p1', status: 'active' }, method: { definition }, items: [meeting] } as never, onDone: () => undefined }));
    expect(html).toContain('>Accepter<');
    expect(html).toContain('>Rejeter<');
    expect(html).not.toContain('Réunion');
    expect(server.calls.map(([m]) => m)).not.toContain('items.get');
  });
});
