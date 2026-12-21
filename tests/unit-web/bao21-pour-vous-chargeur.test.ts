/**
 * BAO-21, étape 2, relance 1 (UC-16, UC-37, UC-42) : le **vrai** chargeur de « Pour vous » (`activity-data.ts`, `loadActivity`), avec
 * `call` simulé (les essais d'intégration rejouent la règle sur l'API réelle, mais avec leur propre chargeur).
 *
 * Espace individuel (D-313). Vérifié : échec de la marque « vu » dit.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';

interface World {
  projects: { id: string; name: string; events: HistoryEvent[] }[];
  seenFails?: boolean;
  /** Liste des personnes (RCD-01) ; absente : vide. */
  people?: { id: string; name: string; me: boolean; aliases: { name: string }[]; accountId: null }[];
}

let world: World;
const calls: { method: string; params: Record<string, unknown> | undefined }[] = [];

function serve(method: string, params: Record<string, unknown> | undefined) {
  calls.push({ method, params });
  const projectId = (params?.projectId ?? params?.id) as string | undefined;
  switch (method) {
    case 'profile.get':
      return { id: 'prof-1', name: 'Poste' };
    case 'activity.seen':
      if (world.seenFails) throw new Error('base verrouillée');
      return { available: true, seq: null };
    case 'people.list':
      return { people: world.people ?? [] };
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
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => serve(method, params)),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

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

beforeEach(() => {
  calls.length = 0;
});
const load = async () => (await import('../../src/renderer/features/reminders/activity-data')).loadActivity();

describe('vrai chargeur de « Pour vous »', () => {
  it('échec de la lecture de la marque « vu » : dit (pas une marque « jamais posée » muette)', async () => {
    world = { seenFails: true, projects: [{ id: 'a', name: 'Alpha', events: [mention('a', 'i1', 3)] }] };
    const r = await load();
    expect(r.seenFailed).toBe(true);
    expect(r.markAvailable).toBe(false);
    const { activitySkippedMessages, ACTIVITY_SEEN_UNREAD } = await import('../../src/renderer/features/reminders/activity-model');
    expect(activitySkippedMessages(r)).toContain(ACTIVITY_SEEN_UNREAD);
  });

  it('RCD-01 (audit du 21/12/2026) : « moi » est la fiche marquée « moi », même si le profil porte un autre nom (comme « Mon travail »)', async () => {
    const lucie = { id: 'p-lucie', name: 'Lucie', me: true, aliases: [], accountId: null };
    world = { people: [lucie], projects: [{ id: 'a', name: 'Alpha', events: [mention('a', 'i1', 3)] }] };
    const r = await load();
    expect(r.result.lines.length).toBeGreaterThan(0);
    // Sans fiche « moi », le nom du profil (« Poste ») : la mention de Lucie ne me concerne pas.
    world = { people: [{ ...lucie, me: false }], projects: [{ id: 'a', name: 'Alpha', events: [mention('a', 'i1', 3)] }] };
    expect((await load()).result.lines).toEqual([]);
  });
});
