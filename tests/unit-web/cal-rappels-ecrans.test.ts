/**
 * CAL-e (D-162) — le chargeur du centre « Rappels » lit les jours de travail une fois, par le crochet unique (compte décidé, D-121), et compte avec
 * les jours de la personne nommée responsable, sinon de l'équipe ; lecture impossible : les jours du calendrier, et l'écran le dit. Les cartes du
 * tableau portent le même calendrier, donc le centre et la notification comptent pareil. `call` simulé, jour du poste figé au jeudi 6 août 2026.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boardMethod_1_2_0, simpleMethod } from '../../src/core/methods/builtin';
import { computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { lineDueLabel, skippedMessages, WORKDAYS_UNREAD } from '../../src/renderer/features/reminders/reminders-model';

type Fn = (method: string, params?: Record<string, unknown>) => unknown;
let impl: Fn = () => null;
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => {
    calls.push(method);
    return impl(method, params);
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

const item = (id: string, projectId: string, typeKey: string, fields: Record<string, unknown>) => ({
  id, projectId, typeKey, ref: `${typeKey[0]!.toUpperCase()}-${id}`, title: `Titre ${id}`, state: typeKey === 'action' ? 'a_faire' : null, fields, phase: null,
  origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null,
});
const day = (d: number) => ({ day: d, part: 'day' });
const state = {
  team: { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null },
  people: [{ name: 'Claire', account: null, rhythm: { weeks: [[1, 2, 3, 4].map(day)], anchor: null }, rhythms: [], off: [], worked: [] }],
  self: { accountId: null, name: 'Moi', team: false, admin: true },
  project: null,
  withdrawn: [],
  holidaysConfirmed: true,
};

function world(workcal: 'ok' | 'fails', items: unknown[], def: unknown = simpleMethod): Fn {
  return (method) => {
    switch (method) {
      case 'access.status':
        return { team: false };
      case 'projects.list':
        return [{ id: 'a', name: 'Projet a' }];
      case 'projects.get':
        return { project: { id: 'a' }, method: { definition: def } };
      case 'items.list':
        return items;
      case 'board.getDone':
        return { projectId: 'a', done: [] };
      case 'workcal.get':
        if (workcal === 'fails') throw new Error('illisible');
        return state;
      default:
        return null;
    }
  };
}

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 7, 6, 12, 0, 0)); // jeudi 6 août 2026, heure locale du poste
});
afterEach(() => vi.useRealTimers());
const load = async () => (await import('../../src/renderer/features/reminders/data')).loadReminders();
const lineOf = (r: Awaited<ReturnType<typeof load>>, id: string) => r.reminders.groups.flatMap((g) => g.lines).find((l) => l.itemId === id)!;

describe('CAL-e : le chargeur compte en jours de travail', () => {
  it('lit les jours de travail une seule fois, et compte avec ceux de la personne responsable, sinon de l’équipe', async () => {
    impl = world('ok', [item('1', 'a', 'action', { echeance: '2026-08-10', responsable: 'Claire' }), item('2', 'a', 'action', { echeance: '2026-08-10' })]);
    const r = await load();
    expect(calls.filter((m) => m === 'workcal.get')).toHaveLength(1);
    expect(r.today).toBe('2026-08-06');
    expect(lineOf(r, '1').work?.count).toBe(2); // jeudi, lundi : Claire ne travaille pas le vendredi
    expect(lineOf(r, '2').work?.count).toBe(3); // jeudi, vendredi, lundi
    expect(lineDueLabel(lineOf(r, '2'))).toBe('dans 3 jours de travail');
    expect(r.skipped.workdaysUnread).toBeUndefined();
  });

  it('jours de travail non lus : les lignes gardent les jours du calendrier, et l’écran le dit', async () => {
    impl = world('fails', [item('2', 'a', 'action', { echeance: '2026-08-09' })]);
    const r = await load();
    expect(r.skipped.workdaysUnread).toBe(true);
    expect(lineOf(r, '2').work).toBeUndefined();
    expect(lineDueLabel(lineOf(r, '2'))).toBe('dans 3 jours');
    expect(skippedMessages(r.skipped)).toContain(WORKDAYS_UNREAD);
  });

  it('les cartes du tableau portent le calendrier : le centre et la notification comptent pareil', async () => {
    impl = world('ok', [item('1', 'a', 'carte', { echeance: '2026-08-10', responsable: 'Claire' }), item('2', 'a', 'carte', { echeance: '2026-08-10' })], boardMethod_1_2_0);
    const r = await load();
    expect(r.boardProjects[0]!.calendarOf).toBeTypeOf('function');
    const board = computeBoardCardReminders(r.boardProjects, r.today, 1);
    // « 1 jour avant » : le lundi 10 est à 2 jours de travail après jeudi pour Claire (vendredi non travaillé) : jeudi → lundi = 1 après aujourd’hui ; pour les autres : 2.
    expect(board.groups[1]!.lines.map((l) => l.itemId)).toEqual(['1']);
    expect(computeBoardCardReminders(r.boardProjects, r.today, 3).groups[1]!.lines.map((l) => l.itemId).sort()).toEqual(['1', '2']);
  });

  it('aucun appel au tableau de bord : le chargeur ne lit ni `dashboard` ni `cockpit`', async () => {
    impl = world('ok', [item('1', 'a', 'action', { echeance: '2026-08-10' })]);
    await load();
    expect(calls.filter((m) => /dashboard|cockpit/.test(m))).toEqual([]);
  });
});
