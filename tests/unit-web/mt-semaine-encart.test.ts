/**
 * Tranche MT-SEMAINE (REV-PI-5 c : « Mon travail » montre d'abord ce qui vous concerne, bouton « Tous mes projets ») : chargement réel
 * (`loadMyWork`) sur une API simulée, puis vue par mode (`scopeWork`, `hasMine`). « Me concerne » = définition de la grille (D-PIL-3) :
 * action désignée par son champ « personne » au nom exact, réunion dont la personne est participante (compte en équipe, nom hors
 * équipe), proposition d'une telle réunion ; une décision dont la personne est seulement décideuse n'y est pas. Les lectures
 * « sautées » et le mode « Tous mes projets » ne changent pas. L'écran (bascule, note de repli) est vérifié en e2e
 * (`tests/e2e/pil-mon-travail.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { toIsoDate } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';

type Handler = (params: unknown) => unknown;
let handlers: Record<string, Handler> = {};
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: async (method: string, params: unknown) => {
    calls.push(method);
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));


const { currentPerson, hasMine, loadMyWork, scopeWork, workRows, MY_WORK_WEEK, myWorkEncarts } = await import('../../src/renderer/features/my-work/data');
const { dueThisWeek } = await import('../../src/core/domain/my-work-week');
const { addDays } = await import('../../src/core/domain/dates');

const today = toIsoDate(new Date());
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const inDays = (n: number) => addDays(today, n);
const items = [
  item('w0', 'action', 'a_faire', { responsable: 'Bruno', echeance: today }),
  item('w6', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(6) }),
  item('w7', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(7) }), // hors fenêtre
  item('late', 'action', 'a_faire', { responsable: 'Bruno', echeance: inDays(-1) }), // en retard : pas deux fois
  item('done', 'action', 'terminee', { responsable: 'Bruno', echeance: inDays(2) }), // terminé
  item('carla', 'action', 'a_faire', { responsable: 'Carla', echeance: inDays(3) }),
  item('reu', 'reunion', 'planifiee', { date_reunion: today }), // date ponctuelle, pas une échéance
  item('nodate', 'action', 'a_faire', { responsable: 'Bruno' }),
];

beforeEach(() => {
  handlers = {
    'access.status': () => ({ team: true, currentAccount: { id: 'acc-bruno', name: 'Bruno' }, selectableAccounts: [] }),
    'access.myPermissions': () => ({
      account: { id: 'acc-bruno', name: 'Bruno', active: true },
      capabilities: ['projects.get', 'items.list', 'meetings.list', 'proposals.list', 'meetings.get'].map((method) => ({ method, decision: 'granted' })),
    }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active' }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: simpleMethod_1_3_0 } }),
    'items.list': () => items,
    'meetings.list': () => [],
    'proposals.list': () => [],
    'meetings.get': () => ({ participants: [] }),
  };
});

describe('MT-SEMAINE — « À faire cette semaine »', () => {
  it('fenêtre : aujourd’hui et les six jours suivants, ni en retard, ni terminé, ni sans échéance', () => {
    const ids = dueThisWeek(simpleMethod_1_3_0, items, today, inDays(6)).map((e) => e.id);
    expect(ids).toEqual(['w0', 'carla', 'w6']);
  });

  it('chargement : « Tous mes projets » = toute la semaine ; « Ce qui me concerne » = mes éléments désignés', async () => {
    const w = await loadMyWork(currentPerson);
    expect(workRows(scopeWork(w, 'all'), 'week').map((r) => r.e.id)).toEqual(['w0', 'carla', 'w6']);
    expect(workRows(scopeWork(w, 'mine'), 'week').map((r) => r.e.id)).toEqual(['w0', 'w6']);
    // un élément en retard n'est pas compté deux fois
    expect(workRows(w, 'overdue').map((r) => r.e.id)).toContain('late');
    expect(workRows(w, 'week').map((r) => r.e.id)).not.toContain('late');
  });

  it('l’encart existe dans la liste des encarts et compte pour « me concerne »', async () => {
    expect(myWorkEncarts()).toContain(MY_WORK_WEEK);
    const w = await loadMyWork(currentPerson);
    expect(hasMine(w, [MY_WORK_WEEK])).toBe(true);
    expect(hasMine(w, ['proposals'])).toBe(false);
  });
});
