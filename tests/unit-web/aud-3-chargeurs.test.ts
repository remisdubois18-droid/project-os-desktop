/**
 * AUD-3 (D-216), angle 2 : trous des essais des chargeurs « Rappels » et « Mon travail », prouvés par mutation.
 * - `loadReminders` : une copie rendue (`handedBack`) ou une copie partielle (`copy`) ne rappelle rien et n'est pas même lue
 *   (mutation : le `continue` de `summary.copy || summary.handedBack` retiré).
 * - `loadMyWork` : une réunion annulée, passée ou au-delà de la semaine n'est pas « cette semaine »
 *   (mutation : le filtre `category !== 'cancelled'` retiré).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { addDays, toIsoDate } from '../../src/core/domain/dates';

type Fn = (method: string, params?: Record<string, unknown>) => unknown;
let impl: Fn = () => null;
const calls: { method: string; params?: Record<string, unknown> }[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => {
    calls.push({ method, params });
    return impl(method, params);
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

beforeEach(() => {
  calls.length = 0;
});

const today = toIsoDate(new Date());
const item = (id: string, projectId: string, typeKey: string, state: string, fields: Record<string, unknown>) =>
  ({ id, projectId, typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null });

function world(summaries: Record<string, unknown>[], meetings: unknown[] = []): Fn {
  return (method) => {
    switch (method) {
      case 'access.status':
        return { team: false, currentAccount: null, selectableAccounts: [] };
      case 'access.myPermissions':
        return { capabilities: ['projects.get', 'items.list', 'meetings.list', 'proposals.list', 'phases.overview', 'checklist.counts', 'board.getDone', 'board.getArchive'].map((m) => ({ method: m, decision: 'always' })) };
      case 'projects.list':
        return summaries;
      case 'projects.get':
        return { project: { id: 'x' }, method: { definition: simpleMethod_1_3_0 } };
      case 'items.list':
        return [item('a1', 'p', 'action', 'a_faire', { echeance: addDays(today, -2) })];
      case 'meetings.list':
        return meetings;
      case 'proposals.list':
        return [];
      default:
        return null;
    }
  };
}

describe('rappels : projets copiés', () => {
  it('une copie rendue ou partielle ne rappelle rien et n’est pas lue', async () => {
    const { loadReminders } = await import('../../src/renderer/features/reminders/data');
    impl = world([
      { id: 'ok', name: 'Propre', status: 'active' },
      { id: 'rendu', name: 'Rendue', status: 'active', handedBack: { at: 't' } },
      { id: 'copie', name: 'Copie', status: 'active', copy: true },
    ]);
    const r = await loadReminders();
    expect(r.reminders.groups.find((g) => g.key === 'overdue')!.lines.map((l) => l.projectName)).toEqual(['Propre']);
    expect(calls.filter((c) => c.method === 'projects.get').map((c) => c.params?.id)).toEqual(['ok']);
  });
});

describe('mon travail : réunions de la semaine', () => {
  it('seules les réunions non annulées d’aujourd’hui à dans six jours comptent', async () => {
    const { loadMyWork } = await import('../../src/renderer/features/my-work/data');
    const m = (id: string, date: string, category: string) => ({ item: item(id, 'p', 'reunion', 'prevue', {}), meetingType: 'reunion', meetingTypeLabel: 'Réunion', date, category, agendaCount: 0, pendingProposals: 0, minutesVersion: null });
    impl = world([{ id: 'p', name: 'Travaux', status: 'active' }], [m('m1', today, 'todo'), m('m2', today, 'cancelled'), m('m3', addDays(today, -1), 'todo'), m('m4', addDays(today, 6), 'todo'), m('m5', addDays(today, 7), 'todo')]);
    const w = await loadMyWork();
    expect(w.projects[0]!.meetings.map((x) => x.item.id)).toEqual(['m1', 'm4']);
  });
});
