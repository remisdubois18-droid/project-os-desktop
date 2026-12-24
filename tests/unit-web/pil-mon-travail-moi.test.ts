/**
 * Tranche PIL-M (REV-PI-5 c : « Mon travail » montre d'abord ce qui vous concerne, bouton « Tous mes projets ») : chargement réel
 * (`loadMyWork`) sur une API simulée, puis vue par mode (`scopeWork`, `hasMine`). « Me concerne » = définition de la grille (D-PIL-3) :
 * action désignée par son champ « personne » au nom exact, réunion dont la personne est participante (par son nom ; espace
 * individuel, D-313), proposition d'une telle réunion ; une décision dont la personne est seulement décideuse n'y est pas. Le mode
 * « Tous mes projets » ne change pas. L'écran (bascule, note de repli) est vérifié en e2e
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
vi.mock('../../src/renderer/api/client', async () => ({
  call: async (method: string, params: unknown) => {
    calls.push(method);
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const { cancelMyWork, currentPerson, hasMine, loadMyWork, mineIncomplete, nextScopeMemory, scopeOf, scopeWork } = await import('../../src/renderer/features/my-work/data');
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
const participants: Record<string, { name: string }[]> = {
  m1: [{ name: 'Bruno D.' }],
  m2: [{ name: 'Carla' }],
  m3: [{ name: 'Bruno' }],
};

function setup(opts: { profile?: string }) {
  handlers = {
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
  it('« Tous mes projets » : les données telles qu’avant PIL-M, aucune lecture en échec', async () => {
    setup({ profile: 'Bruno' });
    const w = await loadMyWork(currentPerson);
    const all = scopeWork(w, 'all').projects[0]!;
    expect(all.overdue.map((e) => e.id).sort()).toEqual(['a1', 'a2', 'a3']);
    expect(all.decisions.map((e) => e.id)).toEqual(['d1']);
    expect(all.meetings.map((m) => m.item.id)).toEqual(['m1', 'm2']);
    expect(all.proposals).toHaveLength(4);
    expect(all.failed).toEqual([]);
  });

  it('individuel : le nom du profil désigne ; participant reconnu par son nom exact', async () => {
    setup({ profile: 'Bruno' });
    const w = await loadMyWork(currentPerson);
    expect(w.me).toEqual({ name: 'Bruno' });
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.overdue.map((e) => e.id)).toEqual(['a1']);
    expect(mine.meetings).toEqual([]); // m1 : « Bruno D. » ≠ « Bruno »
    expect(mine.proposals.map((p) => p.id)).toEqual(['x3']); // m3 : « Bruno »
  });

  it('fiche renommée ou fusionnée : ce qui porte encore une autre écriture de sa fiche la concerne toujours', async () => {
    setup({ profile: 'Bruno' });
    handlers['people.list'] = () => ({ people: [{ id: 'b', name: 'Bruno Duval', me: true, aliases: [{ name: 'Bruno' }] }], distinct: [] });
    const w = await loadMyWork(currentPerson);
    expect(w.me).toEqual({ name: 'Bruno Duval', otherNames: ['Bruno'] });
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.overdue.map((e) => e.id)).toEqual(['a1']);
    expect(mine.proposals.map((p) => p.id)).toEqual(['x3']);
  });

  it('rien ne concerne la personne, ou profil sans nom : `hasMine` faux (l’écran montre tous ses projets)', async () => {
    setup({ profile: 'Zoé' });
    expect(hasMine(await loadMyWork(currentPerson))).toBe(false);
    setup({ profile: '' });
    calls.length = 0;
    const w = await loadMyWork(currentPerson);
    expect(w.me).toBeNull();
    expect(hasMine(w)).toBe(false);
    expect(calls).not.toContain('meetings.get');
  });

  it('sans résolveur (autres appelants) : aucune lecture d’identité ni de participants, suite d’appels d’avant PIL-M', async () => {
    setup({ profile: 'Bruno' });
    const w = await loadMyWork();
    expect(w.me).toBeNull();
    expect(calls).not.toContain('profile.get');
    expect(calls).not.toContain('meetings.get');
  });

  it('lecture de l’identité en échec : rien ne concerne, l’écran reste chargé', async () => {
    setup({ profile: 'Bruno' });
    handlers['profile.get'] = () => {
      throw new Error('profil illisible');
    };
    const w = await loadMyWork(currentPerson);
    expect(w.me).toBeNull();
    expect(w.projects).toHaveLength(1);
    expect(hasMine(w)).toBe(false);
  });

  it('seuls les encarts affichés comptent pour le repli (disposition R-51)', async () => {
    setup({ profile: 'Bruno' });
    const w = await loadMyWork(currentPerson);
    expect(hasMine(w, ['overdue'])).toBe(true);
    expect(hasMine(w, ['decisions'])).toBe(true); // décision à son nom (rôle « responsable », tout type)
    expect(hasMine(w, ['meetings-week'])).toBe(false); // m1 : « Bruno D. » ≠ « Bruno »
  });

  it('réunion source à la corbeille : aucune phrase d’incomplétude ; une vraie lecture en échec est dite', async () => {
    setup({ profile: 'Bruno' });
    const refuse = (code: string) => (p: unknown) => {
      if ((p as { meetingId: string }).meetingId === 'm3') throw Object.assign(new Error('refus'), { code });
      return { participants: [] };
    };
    handlers['meetings.get'] = refuse('IMMUTABLE');
    expect(mineIncomplete(await loadMyWork(currentPerson))).toBe(false);
    handlers['meetings.get'] = refuse('INTERNAL');
    expect(mineIncomplete(await loadMyWork(currentPerson))).toBe(true);
  });

  it('chargement dépassé pendant la lecture des participants : arrêt, aucune lecture de réunion de plus', async () => {
    setup({ profile: 'Bruno' });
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

});

describe('PIL-M — mode de l’écran (mémoire par personne)', () => {
  const enc = ['overdue', 'meetings-week', 'decisions', 'proposals'];
  const work = (me: { name: string } | null, activeCount: number, mineIds: string[]): MyWork =>
    ({
      today,
      weekEnd: today,
      activeCount,
      me,
      projects: activeCount
        ? [{ project: { id: 'p1' }, overdue: [{ id: 'a1' }, { id: 'a2' }], decisions: [], meetings: [], proposals: [], failed: [], mine: { itemIds: mineIds, meetingIds: [] } }]
        : [],
    }) as unknown as MyWork;
  const lea = { name: 'Léa' };
  const bruno = { name: 'Bruno' };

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
    expect(mem).toMatchObject({ person: 'Bruno', initial: 'mine', chosen: null });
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
