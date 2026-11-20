/**
 * BAO-4 relance 7 (n2, UC-18) — fréquence de lecture des parts des affectations dans la section « À replanifier » de l'onglet « Temps ».
 * `resources.project` est lu **une fois à l'ouverture** de l'onglet (dès qu'il y a un candidat), jamais à chaque changement de la liste
 * des candidats ; il est relu seulement sur un avis d'affectation du projet. La section est rendue (`react-dom/server`) plusieurs fois avec
 * un `useQuery` simulé qui, comme le vrai, relance sa lecture quand ses clés changent ; le vrai `loadShares` et le vrai `callIfAllowed`
 * s'exécutent, seul le client est simulé. Mutation visée (relecture C2) : parts relues à chaque `[projectId, candidateKey]`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [] as string[] }));
const hooks = vi.hoisted(() => ({
  slot: 0,
  deps: new Map<number, string>(),
  reloadOn: new Map<number, (n: { entityKind: string; projectId: string | null; action: string }[]) => boolean>(),
  fns: new Map<number, () => Promise<unknown>>(),
  pending: [] as Promise<unknown>[],
}));

vi.mock('../../src/renderer/api/client', async (orig) => {
  const actual = await orig<typeof import('../../src/renderer/api/client')>();
  const answer = async (method: string): Promise<unknown> => {
    if (method === 'access.status') return { team: true, currentAccount: { id: 'a1' } };
    if (method === 'access.myPermissions') return { account: { id: 'a1' }, capabilities: [{ method: 'resources.project', decision: 'granted' }] };
    net.calls.push(method);
    if (method === 'resources.project') return { items: [{ itemId: 'a-1', parts: [{ personId: 'c', name: 'Claire Martin', percent: 40 }], rest: 60 }] };
    return null;
  };
  return { ...actual, call: (m: string) => answer(m), callFor: (_a: unknown, m: string) => answer(m) };
});
// `useQuery` simulé : une case par appel dans l'ordre du rendu ; la lecture part au premier rendu et chaque fois que les clés changent.
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>, deps: readonly unknown[], reloadOn?: (n: never[]) => boolean) => {
    const slot = hooks.slot++;
    const key = JSON.stringify(deps);
    hooks.fns.set(slot, fn);
    if (reloadOn) hooks.reloadOn.set(slot, reloadOn as never);
    if (hooks.deps.get(slot) !== key) {
      hooks.deps.set(slot, key);
      hooks.pending.push(fn().catch(() => null));
    }
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined }) }));
vi.mock('../../src/renderer/components/people-context', async (orig) => ({ ...(await orig<object>()), usePeopleChanged: () => undefined }));

import type { TimesheetSummary } from '../../src/core/contracts/api/timesheets';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { ReplanSection } from '../../src/renderer/features/timesheets/TimesheetTab';

const row = (itemId: string, remaining: number) => ({ itemId, status: 'open', remaining });
const summary = (rows: ReturnType<typeof row>[]) => ({ configured: true, rows, unit: 'j', asOf: '2026-10-08' }) as unknown as TimesheetSummary;
const ctx = (projectId: string) => ({ project: { id: projectId }, method: { definition: simpleMethod }, openItem: () => undefined }) as never;

/** Un rendu de la section (comme React à chaque changement du tableau), puis les lectures parties sont attendues. */
async function render(projectId: string, rows: ReturnType<typeof row>[]): Promise<void> {
  hooks.slot = 0;
  renderToStaticMarkup(createElement(ReplanSection, { data: { summary: summary(rows), calendars: null } as never, ctx: ctx(projectId) }));
  await Promise.all(hooks.pending.splice(0));
}
const sharesReads = () => net.calls.filter((m) => m === 'resources.project').length;

beforeEach(() => {
  net.calls = [];
  hooks.deps.clear();
  hooks.reloadOn.clear();
  hooks.fns.clear();
  hooks.pending = [];
});

describe('relance 7 (n2) — parts des affectations lues une fois par ouverture de l’onglet', () => {
  it('la liste des candidats change trois fois : `resources.project` lu une seule fois ; la section des candidats, elle, se relit', async () => {
    await render('p1', [row('a-1', 6)]);
    expect(sharesReads()).toBe(1);
    const keyOfCandidates = hooks.deps.get(0);
    await render('p1', [row('a-1', 6), row('a-2', 3)]);
    await render('p1', [row('a-2', 3)]);
    await render('p1', [row('a-2', 2), row('a-3', 1)]);
    expect(hooks.deps.get(0)).not.toBe(keyOfCandidates); // sanité : la clé des candidats a bien changé
    expect(sharesReads()).toBe(1);
    // Un rendu de plus sans changement : rien n'est relu.
    await render('p1', [row('a-2', 2), row('a-3', 1)]);
    expect(sharesReads()).toBe(1);
  });

  it('aucun candidat : aucune lecture ; le premier candidat ouvre la lecture ; un autre projet ouvert : une lecture de plus', async () => {
    await render('p1', [row('a-1', 0)]);
    expect(sharesReads()).toBe(0);
    await render('p1', [row('a-1', 4)]);
    expect(sharesReads()).toBe(1);
    await render('p2', [row('b-1', 4)]);
    expect(sharesReads()).toBe(2);
  });

  it('relue seulement sur un avis d’affectation du projet, jamais sur une saisie de temps ni sur un autre projet', async () => {
    await render('p1', [row('a-1', 6)]);
    const reload = hooks.reloadOn.get(1)!;
    expect(reload([{ entityKind: 'resource_assignment', projectId: 'p1', action: 'resources.assign' }])).toBe(true);
    expect(reload([{ entityKind: 'timesheet', projectId: 'p1', action: 'timesheets.set' }])).toBe(false);
    expect(reload([{ entityKind: 'resource_assignment', projectId: 'p2', action: 'resources.assign' }])).toBe(false);
  });
});
