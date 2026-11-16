/**
 * Tranche PIL-M (REV-PI-5 c : « Mon travail » montre d'abord ce qui vous concerne, bouton « Tous mes projets ») : chargement réel
 * (`loadMyWork`) sur une API simulée, puis vue par mode (`scopeWork`, `hasMine`). « Me concerne » = définition de la grille (D-PIL-3) :
 * action désignée par son champ « personne » au nom exact, réunion dont la personne est participante (compte en équipe, nom hors
 * équipe), proposition d'une telle réunion ; une décision dont la personne est seulement décideuse n'y est pas. Les lectures
 * « sautées » et le mode « Tous mes projets » ne changent pas. L'écran (bascule, note de repli) est vérifié en e2e
 * (`tests/e2e/pil-mon-travail.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { Item, Proposal } from '../../src/core/contracts/entities';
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

const { cancelMyWork, currentPerson, hasMine, loadMyWork, mineCoverage, nextScopeMemory, scopeOf, scopeWork } = await import('../../src/renderer/features/my-work/data');
type MyWork = Awaited<ReturnType<typeof loadMyWork>>;

const today = toIsoDate(new Date());
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const meeting = (id: string): MeetingSummary =>
  ({ item: item(id, 'reunion', 'prevue', { date_reunion: today }), meetingType: 'reunion', meetingTypeLabel: 'Réunion', date: today, category: 'todo', agendaCount: 0, pendingProposals: 0, minutesVersion: null }) as MeetingSummary;
const proposal = (id: string, sourceId: string | null): Proposal =>
  ({ id, projectId: 'p1', sourceKind: sourceId ? 'meeting' : 'import', sourceId, sourceExcerpt: null, targetTypeKey: 'action', payload: { title: id, fields: {} }, status: 'pending', createdAt: '', createdBy: '', decidedAt: null, decidedBy: null, decisionNote: null, resultItemId: null }) as Proposal;

const items = [
  item('a1', 'action', 'a_faire', { responsable: 'Bruno', echeance: '2000-01-01' }),
  item('a2', 'action', 'a_faire', { responsable: 'Carla', echeance: '2000-01-01' }),
  item('a3', 'action', 'a_faire', { responsable: 'bruno', echeance: '2000-01-01' }),
  item('d1', 'decision', 'a_instruire', { decideur: 'Bruno' }),
];
const participants: Record<string, { name: string; accountId: string | null }[]> = {
  m1: [{ name: 'Bruno D.', accountId: 'acc-bruno' }],
  m2: [{ name: 'Carla', accountId: 'acc-carla' }],
  m3: [{ name: 'Bruno', accountId: null }],
};

function setup(opts: { team: boolean; account?: { id: string; name: string } | null; profile?: string; meetingsGet?: boolean; itemsList?: 'granted' | 'partial' }) {
  const granted = ['projects.get', 'meetings.list', 'proposals.list', ...(opts.meetingsGet === false ? [] : ['meetings.get'])];
  handlers = {
    'access.status': () => ({ team: opts.team, currentAccount: opts.team ? (opts.account ?? null) : null, selectableAccounts: [] }),
    'access.myPermissions': () => ({
      account: opts.team && opts.account ? { ...opts.account, active: true } : null,
      capabilities: [...granted.map((method) => ({ method, decision: 'granted' })), { method: 'items.list', decision: opts.itemsList ?? 'granted' }],
    }),
    'profile.get': () => ({ name: opts.profile ?? '' }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active' }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: simpleMethod_1_3_0 } }),
    'items.list': () => items,
    'meetings.list': () => [meeting('m1'), meeting('m2')],
    'proposals.list': () => [proposal('x1', 'm1'), proposal('x2', 'm2'), proposal('x3', 'm3'), proposal('x4', null)],
    'meetings.get': (p) => ({ participants: participants[(p as { meetingId: string }).meetingId] ?? [] }),
  };
}

beforeEach(() => {
  calls.length = 0;
});

describe('PIL-M — « Mon travail » : ce qui me concerne', () => {
  it('équipe : les actions désignées au nom exact, les réunions où le compte participe et leurs propositions', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    const w = await loadMyWork(currentPerson);
    expect(w.me).toEqual({ name: 'Bruno', accountId: 'acc-bruno' });
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.overdue.map((e) => e.id)).toEqual(['a1']); // « bruno » (casse) ne désigne pas Bruno
    expect(mine.decisions).toEqual([]); // seulement décideur : hors de « me concerne » (D-PIL-3)
    expect(mine.meetings.map((m) => m.item.id)).toEqual(['m1']); // reconnu par son compte, nom affiché différent
    expect(mine.proposals.map((p) => p.id)).toEqual(['x1']); // m3 lu comme source, Bruno par nom sans compte : non reconnu en équipe
    expect(hasMine(w)).toBe(true);
  });

  it('« Tous mes projets » : les données telles qu’avant PIL-M, lectures sautées inchangées', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    const w = await loadMyWork(currentPerson);
    const all = scopeWork(w, 'all').projects[0]!;
    expect(all.overdue.map((e) => e.id).sort()).toEqual(['a1', 'a2', 'a3']);
    expect(all.decisions.map((e) => e.id)).toEqual(['d1']);
    expect(all.meetings.map((m) => m.item.id)).toEqual(['m1', 'm2']);
    expect(all.proposals).toHaveLength(4);
    expect(all.skipped).toEqual([]);
    expect(all.failed).toEqual([]);
  });

  it('sans le droit `meetings.get` : aucun appel, aucune lecture sautée de plus, aucune réunion « à moi »', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, meetingsGet: false });
    const w = await loadMyWork(currentPerson);
    expect(calls).not.toContain('meetings.get');
    const p = w.projects[0]!;
    expect(p.skipped).toEqual([]);
    expect(scopeWork(w, 'mine').projects[0]!.meetings).toEqual([]);
    expect(scopeWork(w, 'mine').projects[0]!.overdue.map((e) => e.id)).toEqual(['a1']);
  });

  it('individuel : le nom du profil désigne ; participant reconnu par son nom exact', async () => {
    setup({ team: false, profile: 'Bruno' });
    const w = await loadMyWork(currentPerson);
    expect(w.me).toEqual({ name: 'Bruno', accountId: null });
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.overdue.map((e) => e.id)).toEqual(['a1']);
    expect(mine.meetings).toEqual([]); // m1 : « Bruno D. » ≠ « Bruno »
    expect(mine.proposals.map((p) => p.id)).toEqual(['x3']); // m3 : « Bruno » sans compte
  });

  it('rien ne concerne la personne, ou aucun compte choisi : `hasMine` faux (l’écran montre tous ses projets)', async () => {
    setup({ team: false, profile: 'Zoé' });
    expect(hasMine(await loadMyWork(currentPerson))).toBe(false);
    setup({ team: true, account: null });
    calls.length = 0;
    const w = await loadMyWork(currentPerson);
    expect(w.me).toBeNull();
    expect(hasMine(w)).toBe(false);
    expect(calls).not.toContain('meetings.get');
  });

  it('sans résolveur (autres appelants) : aucune lecture d’identité ni de participants, suite d’appels d’avant PIL-M', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    const w = await loadMyWork();
    expect(w.me).toBeNull();
    expect(calls).not.toContain('profile.get');
    expect(calls).not.toContain('meetings.get');
    expect(calls.filter((c) => c === 'access.status')).toHaveLength(1); // celle de `readProjectRights` seulement
    // Droits lus sans `meetings.get` (G5) : accordés pour l'espace, aucune relecture par projet (MC73-UB-7 gardé).
    expect(calls.filter((c) => c === 'access.myPermissions')).toHaveLength(1);
  });

  it('lecture de l’identité en échec : rien ne concerne, l’écran reste chargé', async () => {
    setup({ team: false, profile: 'Bruno' });
    handlers['profile.get'] = () => {
      throw new Error('profil illisible');
    };
    const w = await loadMyWork(currentPerson);
    expect(w.me).toBeNull();
    expect(w.projects).toHaveLength(1);
    expect(hasMine(w)).toBe(false);
  });

  it('lecteur partiel (`items.list` partiel) ou sans `meetings.get` : « me concerne » dit incomplet, jamais « rien ne vous est attribué »', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, itemsList: 'partial' });
    const partial = await loadMyWork(currentPerson);
    expect(partial.projects[0]!.skipped).toContain('items.list');
    expect(mineCoverage(partial)).toEqual({ rights: true, errors: false });
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, meetingsGet: false });
    expect(mineCoverage(await loadMyWork(currentPerson)).rights).toBe(true);
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    expect(mineCoverage(await loadMyWork(currentPerson))).toEqual({ rights: false, errors: false });
  });

  it('seuls les encarts affichés comptent pour le repli (disposition R-51)', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    const w = await loadMyWork(currentPerson);
    expect(hasMine(w, ['overdue'])).toBe(true);
    expect(hasMine(w, ['decisions'])).toBe(false); // seule la décision (non désignée) serait affichée
  });

  it('chargement dépassé pendant la lecture des participants : arrêt, aucune lecture de réunion de plus', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' } });
    let first = true;
    handlers['meetings.get'] = (p) => {
      if (first) {
        first = false;
        cancelMyWork(); // écran quitté pendant la première lecture
      }
      return { participants: participants[(p as { meetingId: string }).meetingId] ?? [] };
    };
    await expect(loadMyWork(currentPerson)).rejects.toMatchObject({ name: 'SupersededLoadError' });
    expect(calls.filter((c) => c === 'meetings.get')).toHaveLength(1);
  });

  it('écran quitté pendant la lecture des droits : aucune lecture d’identité (G4)', async () => {
    setup({ team: false, profile: 'Bruno' });
    const status = handlers['access.status']!;
    handlers['access.status'] = (p) => {
      cancelMyWork();
      return status(p);
    };
    await expect(loadMyWork(currentPerson)).rejects.toMatchObject({ name: 'SupersededLoadError' });
    expect(calls).not.toContain('profile.get');
  });
});

describe('PIL-M — mode de l’écran (mémoire par personne)', () => {
  const enc = ['overdue', 'meetings-week', 'decisions', 'proposals'];
  const work = (me: { name: string; accountId: string | null } | null, activeCount: number, mineIds: string[]): MyWork =>
    ({
      today,
      weekEnd: today,
      activeCount,
      me,
      projects: activeCount
        ? [{ project: { id: 'p1' }, overdue: [{ id: 'a1' }, { id: 'a2' }], decisions: [], meetings: [], proposals: [], skipped: [], failed: [], mine: { itemIds: mineIds, meetingIds: [] } }]
        : [],
    }) as unknown as MyWork;
  const lea = { name: 'Léa', accountId: 'acc-lea' };
  const bruno = { name: 'Bruno', accountId: 'acc-bruno' };

  it('mode par défaut figé au premier chargement avec projets ; une relecture ne le change pas', () => {
    let mem = nextScopeMemory(null, work(lea, 1, []), enc);
    expect(mem).toMatchObject({ initial: 'all', chosen: null });
    expect(scopeOf(mem, work(lea, 1, []), enc)).toBe('all');
    const reloaded = work(lea, 1, ['a1']); // une action la concerne maintenant
    mem = nextScopeMemory(mem, reloaded, enc);
    expect(scopeOf(mem, reloaded, enc)).toBe('all');
  });

  it('espace sans projet : rien n’est figé ; le premier chargement avec projets décide', () => {
    let mem = nextScopeMemory(null, work(lea, 0, []), enc);
    expect(mem).toBeNull();
    mem = nextScopeMemory(mem, work(lea, 1, ['a1']), enc);
    expect(mem).toMatchObject({ initial: 'mine' });
  });

  it('changement de personne : mémoire remise à zéro (choix et mode par défaut)', () => {
    let mem = nextScopeMemory(null, work(lea, 1, []), enc);
    mem = { ...mem!, chosen: 'mine' };
    mem = nextScopeMemory(mem, work(bruno, 1, ['a1']), enc);
    expect(mem).toMatchObject({ person: 'acc-bruno|Bruno', initial: 'mine', chosen: null });
  });

  it('sans identité : rien n’est figé, le mode suit les données ; un choix explicite est gardé (G3)', () => {
    let mem = nextScopeMemory(null, work(null, 1, []), enc);
    expect(mem).toBeNull();
    expect(scopeOf(mem, work(null, 1, []), enc)).toBe('all');
    mem = { person: '', initial: null, chosen: 'mine' };
    mem = nextScopeMemory(mem, work(null, 1, []), enc);
    expect(scopeOf(mem, work(null, 1, []), enc)).toBe('mine');
  });

  it('le choix de la visite l’emporte sur le mode figé', () => {
    const mem = { ...nextScopeMemory(null, work(lea, 1, ['a1']), enc)!, chosen: 'all' as const };
    expect(scopeOf(nextScopeMemory(mem, work(lea, 1, ['a1']), enc), work(lea, 1, ['a1']), enc)).toBe('all');
  });
});
