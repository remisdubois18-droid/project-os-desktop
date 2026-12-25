/**
 * D-422 (audit du 16/12/2026, lot D « écrans métier ») — règles pures et chargement de « Mon travail » sur une API simulée :
 * - UX-N11 : « À venir (30 jours) » (après la semaine de l'écran, jusqu'à aujourd'hui + 30) et « Tous mes éléments ouverts » ; détail
 *   du nombre du bouton « Rappels » ;
 * - UX-N12 : réunion passée encore ouverte = « À clore » ;
 * - FUN-N20 : point de l'ordre du jour qui traite une décision ouverte ;
 * - UX-N14 : la famille « card » de la recherche s'appelle « Éléments ».
 * Les écrans sont vérifiés en e2e (`tests/e2e/d422-ecrans-metier.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

type Handler = (params: unknown) => unknown;
let handlers: Record<string, Handler> = {};
vi.mock('../../src/renderer/api/client', async () => ({
  call: async (method: string, params: unknown) => {
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const { currentPerson, loadMyWork, scopeWork, workRows, rowMeta, UPCOMING_DAYS } = await import('../../src/renderer/features/my-work/data');
const { LIST_TITLES } = await import('../../src/renderer/features/my-work/MyWorkUpcoming');
const { buttonTotal, totalBreakdown } = await import('../../src/renderer/features/reminders/reminders-model');
const { meetingToClose } = await import('../../src/renderer/features/meetings/PastMeetingClose');
const { pendingDecisionOf } = await import('../../src/renderer/features/meetings/DecideInSession');
const { fieldsToAsk, remainingReasons } = await import('../../src/renderer/features/meetings/decide-in-session');
const { KIND_LABEL } = await import('../../src/renderer/features/search/search-messages');
const { cardWorkCounts } = await import('../../src/renderer/features/projects/progress-counts');

const today = toIsoDate(new Date());
const inDays = (n: number) => addDays(today, n);
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const items = [
  item('w3', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(3) }), // cette semaine
  item('j7', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(7) }), // à venir (le constat : A-16 à J+7)
  item('j30', 'action', 'en_cours', { responsable: 'Bruno', echeance: inDays(30) }), // à venir, dernier jour
  item('j31', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(31) }), // au-delà
  item('carla', 'action', 'a_faire', { responsable: 'Carla', echeance: inDays(10) }), // à venir, pas à moi
  item('late', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(-2) }),
  item('nodate', 'action', 'a_faire', { responsable: 'Bruno' }),
  item('done', 'action', 'terminee', { responsable: 'Bruno', echeance: inDays(12) }),
];

beforeEach(() => {
  handlers = {
    'profile.get': () => ({ name: 'Bruno' }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active' }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: simpleMethod } }),
    'items.list': () => items,
    'meetings.list': () => [],
    'proposals.list': () => [],
    'meetings.get': () => ({ participants: [] }),
  };
});

describe('UX-N11 — « À venir (30 jours) » et « Tous mes éléments ouverts »', () => {
  it('à venir : après la semaine de l’écran, jusqu’à aujourd’hui + 30 ; ni terminé, ni sans date, ni en retard', async () => {
    const w = await loadMyWork(currentPerson);
    expect(UPCOMING_DAYS).toBe(30);
    expect(w.upcomingEnd).toBe(inDays(30));
    expect(workRows(scopeWork(w, 'all'), 'upcoming').map((r) => r.e.id)).toEqual(['j7', 'carla', 'j30']);
    expect(workRows(scopeWork(w, 'mine'), 'upcoming').map((r) => r.e.id)).toEqual(['j7', 'j30']);
    expect(workRows(w, 'week').map((r) => r.e.id)).toEqual(['w3']);
    const j7 = workRows(w, 'upcoming')[0]!;
    expect(rowMeta('upcoming', j7)).toBe(`Travaux · Bruno · échéance ${j7.e.date!.split('-').reverse().join('/')}`);
  });

  it('tous mes éléments ouverts : en retard, à venir, au-delà de 30 jours et sans date ; jamais terminées', async () => {
    const w = await loadMyWork(currentPerson);
    const mine = workRows(scopeWork(w, 'mine'), 'open').map((r) => r.e.id);
    expect(mine).toEqual(expect.arrayContaining(['late', 'w3', 'j7', 'j30', 'j31', 'nodate']));
    expect(mine).not.toContain('done');
    expect(mine).not.toContain('carla');
    expect(LIST_TITLES.open!('mine')).toBe('Tous mes éléments ouverts');
    expect(LIST_TITLES.open!('all')).toBe('Tous les éléments ouverts');
    expect(LIST_TITLES.upcoming!('mine')).toBe('À venir (30 jours)');
  });

  it('rappels : le nombre du bouton est décomposé', () => {
    const line = (group: string) => ({ group, projectId: 'p', projectName: 'P', itemId: 'x', ref: 'A-1', title: 't', date: null, days: null, phaseKey: null });
    const reminders = {
      groups: [
        { key: 'overdue', lines: [line('overdue'), line('overdue'), line('overdue')] },
        { key: 'milestones', lines: [line('milestones')] },
        { key: 'meetings', lines: [] },
        { key: 'soon', lines: [line('soon'), line('soon')] },
        { key: 'decisions', lines: [] },
        { key: 'modules', lines: [] },
      ],
      counts: { overdue: 3, milestones: 1, meetings: 0, soon: 2, decisions: 0, modules: 0 },
      total: 6,
    } as never;
    const projects = '3 en retard, 1 jalon, 2 échéances proches';
    const none = { groups: [], counts: {}, total: 0 } as never;
    expect(totalBreakdown(reminders, 0)).toBe(`Le nombre 6 du bouton additionne : ${projects}. Tous vos projets actifs comptent, pas seulement ce qui vous concerne.`);
    expect(totalBreakdown(none, 0)).toBeNull();
    // Les rappels demandés par la personne et arrivés à l'heure (D-602) comptent dans le bouton : la phrase les cite.
    expect(buttonTotal(reminders, 4)).toBe(10);
    expect(totalBreakdown(reminders, 4)).toBe(`Le nombre 10 du bouton additionne : ${projects}, 4 rappels pour maintenant. Tous vos projets actifs comptent, pas seulement ce qui vous concerne.`);
    expect(totalBreakdown(none, 1)).toBe('Le nombre 1 du bouton additionne : 1 rappel pour maintenant.');
    // Les nombres cités font exactement celui du bouton.
    for (const [r, due] of [[reminders, 0], [reminders, 1], [reminders, 4], [none, 2]] as const) {
      const [total, ...parts] = totalBreakdown(r, due)!.match(/\d+/g)!.map(Number);
      expect(total).toBe(buttonTotal(r, due));
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});

describe('UX-N12 — réunion passée « À clore »', () => {
  it('passée et à faire ou en cours ; ni tenue, ni annulée, ni à venir, ni sans date', () => {
    expect(meetingToClose({ date: inDays(-1), category: 'todo' }, today)).toBe(true);
    expect(meetingToClose({ date: inDays(-1), category: 'active' }, today)).toBe(true);
    expect(meetingToClose({ date: inDays(-1), category: 'done' }, today)).toBe(false);
    expect(meetingToClose({ date: inDays(-1), category: 'cancelled' }, today)).toBe(false);
    expect(meetingToClose({ date: today, category: 'todo' }, today)).toBe(false);
    expect(meetingToClose({ date: null, category: 'todo' }, today)).toBe(false);
  });
});

describe('FUN-N20 — point qui traite une décision ouverte', () => {
  const ctx = (list: Item[]) => ({ method: { definition: simpleMethod }, items: list }) as never;
  it('décision « À instruire » : offerte ; prise, abandonnée, action ou point libre : non', () => {
    const d = item('d1', 'decision', 'a_instruire', {});
    expect(pendingDecisionOf(ctx([d]), { itemId: 'd1' })?.id).toBe('d1');
    expect(pendingDecisionOf(ctx([item('d1', 'decision', 'prise', {})]), { itemId: 'd1' })).toBeNull();
    expect(pendingDecisionOf(ctx([item('d1', 'decision', 'abandonnee', {})]), { itemId: 'd1' })).toBeNull();
    expect(pendingDecisionOf(ctx([item('a1', 'action', 'a_faire', {})]), { itemId: 'a1' })).toBeNull();
    expect(pendingDecisionOf(ctx([d]), { itemId: null })).toBeNull();
  });

  it('« Décideur » exigé par la méthode et vide : demandé dans le dialogue ; rempli : rien à demander, rien ne bloque', () => {
    const empty = item('d1', 'decision', 'a_instruire', {});
    expect(fieldsToAsk(simpleMethod, empty, 'prise', 'date_decision').map((f) => f.label)).toEqual(['Décideur']);
    expect(remainingReasons(simpleMethod, empty, 'prise', { date_decision: '2027-01-14' })).toEqual(['Le champ « Décideur » doit être renseigné.']);
    expect(remainingReasons(simpleMethod, empty, 'prise', { date_decision: '2027-01-14', decideur: 'Claire Martin' })).toEqual([]);
    const known = item('d2', 'decision', 'a_instruire', { decideur: 'Claire Martin' });
    expect(fieldsToAsk(simpleMethod, known, 'prise', 'date_decision')).toEqual([]);
    expect(remainingReasons(simpleMethod, known, 'prise', { date_decision: '2027-01-14' })).toEqual([]);
  });
});

describe('UX-N14 et FUN-N23 — mots et nombres des écrans', () => {
  it('recherche : « Éléments » ; carte du projet : nombres du travail, sinon de tous les éléments', () => {
    expect(KIND_LABEL.card).toBe('Éléments');
    const counts = { total: 9, todo: 4, active: 2, done: 3, cancelled: 0, none: 0 };
    expect(cardWorkCounts({ counts, work: { open: 1, done: 1, cancelled: 0 } })).toEqual({ open: 1, done: 1 });
    expect(cardWorkCounts({ counts })).toEqual({ open: 6, done: 3 });
  });
});
