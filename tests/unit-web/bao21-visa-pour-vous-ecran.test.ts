/**
 * BAO-21, étape 3 : « Pour vous » lit aussi les événements du circuit de visa. Le **vrai** chargeur (`loadActivity`), `call` et
 * `callFor` simulés : `history.list` demande les genres `item`, `comment` et `document_review`, et rien d'autre ne change dans la
 * lecture ; la demande de visa fait une ligne ; textes des lignes ; un avis `document_review` relance « Pour vous ».
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityLine } from '../../src/core/activity';
import type { ChangeNotice, HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { ACTIVITY_HORIZON_NOTE, activityLineMeta, activityNoticesRelevant, activityRoute } from '../../src/renderer/features/reminders/activity-model';

const LUCIE = { id: 'acc-lucie', name: 'Lucie' };
const calls: { method: string; params: Record<string, unknown> | undefined }[] = [];
const opened: HistoryEvent = {
  seq: 12,
  id: 'e12',
  at: new Date().toISOString(),
  actorId: 'acc-paul',
  actorName: 'Paul',
  projectId: 'p1',
  entityKind: 'document_review',
  entityId: 'doc-1',
  action: 'docReview.opened',
  changes: [],
  data: { ref: 'N-1', title: 'Cahier des charges', circuitId: 'c1', version: 2, reviewers: [{ accountId: LUCIE.id, name: 'Lucie' }] },
  correlationId: null,
};

function serve(method: string, params: Record<string, unknown> | undefined) {
  calls.push({ method, params });
  switch (method) {
    case 'access.status':
      return { team: true, currentAccount: LUCIE, selectableAccounts: [LUCIE, { id: 'acc-paul', name: 'Paul' }] };
    case 'profile.get':
      return { id: 'prof-1', name: 'Poste' };
    case 'access.myPermissions':
      return { account: { id: LUCIE.id }, capabilities: ['projects.list', 'projects.get', 'history.list'].map((m) => ({ method: m, decision: 'always' })) };
    case 'activity.seen':
      return { available: true, seq: null };
    case 'projects.list':
      return [{ id: 'p1', name: 'Alpha', copy: false, handedBack: false }];
    case 'projects.get':
      return { project: { id: 'p1' }, method: { definition: simpleMethod } };
    case 'history.list':
      // Le noyau ne rend que les genres demandés.
      return (params?.kinds as string[]).includes('document_review') ? [opened] : [];
    default:
      return null;
  }
}

vi.mock('../../src/renderer/api/client', () => ({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => serve(method, params)),
  callFor: vi.fn(async (_account: unknown, method: string, params?: Record<string, unknown>) => serve(method, params)),
  accountOfStatus: (status: { team?: unknown; currentAccount?: { id?: unknown } | null }) =>
    status.team === true ? (typeof status.currentAccount?.id === 'string' ? status.currentAccount.id : null) : undefined,
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

beforeEach(() => {
  calls.length = 0;
});

describe('chargeur : genres lus', () => {
  it('`history.list` lit `item`, `comment` et `document_review`, même projet, même borne ; la demande de visa fait une ligne', async () => {
    const { loadActivity, ACTIVITY_EVENTS_PER_PROJECT } = await import('../../src/renderer/features/reminders/activity-data');
    const load = await loadActivity();
    const history = calls.filter((c) => c.method === 'history.list');
    expect(history.map((c) => c.params)).toEqual([{ projectId: 'p1', kinds: ['item', 'comment', 'document_review'], limit: ACTIVITY_EVENTS_PER_PROJECT }]);
    expect(load.result.lines).toEqual([expect.objectContaining({ key: 'visa-request:c1', kind: 'visa_request', itemId: 'doc-1', ref: 'N-1', title: 'Cahier des charges', by: 'Paul', version: 2 })]);
    expect(load.lastSeq).toBe(12);
    // Aucune lecture de plus qu'à l'étape 2 : ni `docReview.list`, ni `documents.get`, ni `items.get`.
    expect(calls.map((c) => c.method).filter((m) => m.startsWith('docReview.') || m.startsWith('documents.') || m.startsWith('items.'))).toEqual([]);
  });
});

describe('textes des lignes de visa', () => {
  const line = (o: Partial<ActivityLine>): ActivityLine => ({ key: 'k', kind: 'visa_request', projectId: 'p1', projectName: 'Alpha', itemId: 'doc-1', ref: 'N-1', title: 'Cahier', at: '2026-11-27T09:00:00.000Z', seq: 3, by: 'Paul', ...o });
  it('visa demandé, visa posé, visa changé : la version et le visa sont écrits', () => {
    expect(activityLineMeta(line({ version: 2 }), 'hier')).toBe('Paul vous demande votre visa sur la version 2 · Alpha · hier');
    expect(activityLineMeta(line({}), 'hier')).toBe('Paul vous demande votre visa · Alpha · hier');
    expect(activityLineMeta(line({ kind: 'visa_given', by: 'Lucie', verdict: 'favorable_with_reserves', version: 2 }), 'hier')).toBe('Lucie a posé son visa sur la version 2 : Favorable avec réserves · Alpha · hier');
    expect(activityLineMeta(line({ kind: 'visa_changed', by: 'Lucie', verdict: 'unfavorable', version: 2 }), 'hier')).toBe('Lucie a changé son visa sur la version 2 : Défavorable · Alpha · hier');
    expect(activityLineMeta(line({ kind: 'visa_given', by: null, verdict: 'favorable' }), 'hier')).toBe('Une personne a posé son visa : Favorable · Alpha · hier');
  });

  it('la ligne ouvre la fiche du document ; la note d’horizon cite les visas', () => {
    expect(activityRoute(line({}))).toEqual({ kind: 'project', projectId: 'p1', itemId: 'doc-1' });
    expect(ACTIVITY_HORIZON_NOTE).toContain('visas');
  });
});

describe('relecture', () => {
  const n = (entityKind: string): ChangeNotice => ({ entityKind, entityId: 'x', action: 'a', projectId: 'p1' }) as ChangeNotice;
  it('un avis du circuit de visa relance « Pour vous » ; un avis de document seul, non', () => {
    expect(activityNoticesRelevant([n('document_review')])).toBe(true);
    expect(activityNoticesRelevant([n('document')])).toBe(false);
    expect(activityNoticesRelevant([n('access_denial')])).toBe(false);
  });
});
