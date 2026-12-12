/**
 * BAO-21, étape 2, relance 1 (UC-16, UC-37, UC-42) : le **vrai** chargeur de « Pour vous » (`activity-data.ts`, `loadActivity`), avec
 * `call` et `callFor` simulés (les essais d'intégration rejouent la règle sur l'API réelle, mais avec leur propre chargeur).
 *
 * Espace individuel (D-313). Vérifié : échec de la marque « vu » dit.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';

type Decision = 'always' | 'granted' | 'partial' | 'denied';
interface Account {
  id: string;
  name: string;
}
interface World {
  /** Comptes rendus par les lectures successives de `access.status` (le dernier se répète). */
  statuses: Account[];
  workspace: Record<string, Decision>;
  projects: { id: string; name: string; caps: Record<string, Decision>; events: HistoryEvent[] }[];
  seenFails?: boolean;
}

let world: World;
let statusReads = 0;
const calls: { account: unknown; method: string; params: Record<string, unknown> | undefined; pinned: boolean }[] = [];
const denials: string[] = [];
const ALWAYS = new Set(['access.status', 'access.myPermissions', 'profile.get', 'activity.seen', 'activity.markSeen']);

function current(): Account {
  return world.statuses[Math.min(statusReads, world.statuses.length) - 1] ?? world.statuses[0]!;
}
function decisionOf(method: string, projectId: string | undefined): Decision {
  const p = world.projects.find((x) => x.id === projectId);
  return p?.caps[method] ?? world.workspace[method] ?? 'denied';
}
function serve(method: string, params: Record<string, unknown> | undefined, pinned: boolean, account: unknown) {
  calls.push({ account, method, params, pinned });
  const projectId = (params?.projectId ?? params?.id) as string | undefined;
  if (!ALWAYS.has(method)) {
    const d = decisionOf(method, projectId);
    // Le noyau refuse et inscrit le refus : c'est ce que le chargeur ne doit jamais provoquer.
    if (d !== 'always' && d !== 'granted') {
      denials.push(`${method}:${projectId ?? '-'}`);
      throw Object.assign(new Error('refusé'), { code: 'forbidden' });
    }
  }
  switch (method) {
    case 'access.status': {
      statusReads++;
      const a = current();
      return { team: true, currentAccount: a, selectableAccounts: [{ id: 'acc-lucie', name: 'Lucie' }, { id: 'acc-paul', name: 'Paul' }] };
    }
    case 'profile.get':
      return { id: 'prof-1', name: 'Poste' };
    case 'access.myPermissions': {
      const a = current();
      const p = world.projects.find((x) => x.id === params?.projectId);
      const caps = p ? { ...world.workspace, ...p.caps } : world.workspace;
      return { account: { id: a.id }, capabilities: Object.entries(caps).map(([m, decision]) => ({ method: m, decision })) };
    }
    case 'activity.seen':
      if (world.seenFails) throw new Error('base verrouillée');
      return { available: true, seq: null };
    case 'people.list':
      return { people: [] };
    case 'projects.list':
      return world.projects.map((p) => ({ id: p.id, name: p.name, copy: false, handedBack: false }));
    case 'projects.get':
      return { project: { id: projectId }, method: { definition: simpleMethod } };
    case 'history.list':
      return world.projects.find((p) => p.id === projectId)!.events;
    default:
      return null;
  }
}

vi.mock('../../src/renderer/api/client', () => ({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => serve(method, params, false, undefined)),
  callFor: vi.fn(async (account: unknown, method: string, params?: Record<string, unknown>) => serve(method, params, true, account)),
  accountOfStatus: (status: { team?: unknown; currentAccount?: { id?: unknown } | null }) =>
    status.team === true ? (typeof status.currentAccount?.id === 'string' ? status.currentAccount.id : null) : undefined,
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

const LUCIE = { id: 'acc-lucie', name: 'Lucie' };
const PAUL = { id: 'acc-paul', name: 'Paul' };
const mention = (projectId: string, itemId: string, seq: number): HistoryEvent => ({
  seq,
  id: `e${seq}`,
  at: new Date().toISOString(),
  actorId: PAUL.id,
  actorName: 'Paul',
  projectId,
  entityKind: 'comment',
  entityId: itemId,
  action: 'comment.added',
  changes: [],
  data: { ref: `A-${itemId}`, title: `Titre ${itemId}`, commentId: `c${seq}`, 'Texte après': '@Lucie regarde' },
  correlationId: null,
});
const READER: Record<string, Decision> = { 'projects.get': 'always', 'history.list': 'always' };

beforeEach(() => {
  calls.length = 0;
  denials.length = 0;
  statusReads = 0;
});
const load = async () => (await import('../../src/renderer/features/reminders/activity-data')).loadActivity();
const historyCalls = () => calls.filter((c) => c.method === 'history.list').map((c) => c.params?.projectId);

describe('vrai chargeur de « Pour vous »', () => {
  it('échec de la lecture de la marque « vu » : dit (pas une marque « jamais posée » muette)', async () => {
    world = { statuses: [LUCIE], seenFails: true, workspace: { 'projects.list': 'always' }, projects: [{ id: 'a', name: 'Alpha', caps: READER, events: [mention('a', 'i1', 3)] }] };
    const r = await load();
    expect(r.seenFailed).toBe(true);
    expect(r.markAvailable).toBe(false);
    const { activitySkippedMessages, ACTIVITY_SEEN_UNREAD } = await import('../../src/renderer/features/reminders/activity-model');
    expect(activitySkippedMessages(r)).toContain(ACTIVITY_SEEN_UNREAD);
  });
});
