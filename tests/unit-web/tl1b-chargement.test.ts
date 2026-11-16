/**
 * TL1B, étape 2a (UC-15, UC-16 ; D-66, D-69) — le chargeur du centre « Rappels » lit les cartes du tableau et leur marque
 * « Terminé » : seulement pour un projet qui a une carte candidate datée, seulement si le droit est acquis (aucun appel
 * refusé), une lecture en échec comptée jamais levée, rien de plus relu quand « Me prévenir » change. Le champ `reminders`
 * du résultat est identique avec ou sans données de tableau. `call` simulé.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boardMethod_1_2_0, simpleMethod } from '../../src/core/methods/builtin';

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

const item = (id: string, projectId: string, typeKey: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id, projectId, typeKey, ref: `${typeKey[0]!.toUpperCase()}-${id}`, title: `Titre ${id}`, state: typeKey === 'action' ? 'a_faire' : null, fields, phase: null,
  origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null, ...extra,
});
const summary = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: `Projet ${id}`, ...extra });

interface World {
  team?: boolean;
  projects: { id: string; def: unknown; items: unknown[]; done?: unknown; mayDone?: boolean; mayItems?: boolean; copy?: boolean }[];
}
function world(w: World): Fn {
  return (method, params) => {
    const p = w.projects.find((x) => x.id === (params?.projectId ?? params?.id));
    switch (method) {
      case 'access.status':
        return { team: !!w.team };
      case 'access.myPermissions': {
        if (!p) return { account: null, capabilities: [{ method: 'projects.list', decision: 'always' }] }; // droits de l'espace : rien d'accordé pour tout l'espace, chaque projet est relu
        const caps = (ok: boolean, m: string) => (ok ? [{ method: m, decision: 'always' }] : []);
        return { account: null, capabilities: [{ method: 'projects.get', decision: 'always' }, ...caps(p?.mayItems !== false, 'items.list'), ...caps(p?.mayDone !== false, 'board.getDone'), { method: 'phases.overview', decision: 'always' }] };
      }
      case 'projects.list':
        return w.projects.map((x) => summary(x.id, x.copy ? { copy: true } : {}));
      case 'projects.get':
        return { project: { id: p!.id }, method: { definition: p!.def } };
      case 'items.list':
        return p!.items;
      case 'board.getDone':
        if (p!.done instanceof Error) throw p!.done;
        return { projectId: p!.id, done: p!.done ?? [] };
      default:
        return null;
    }
  };
}

beforeEach(() => {
  calls.length = 0;
});
const TODAY_CARD = { echeance: '2026-10-01' };
const load = async () => (await import('../../src/renderer/features/reminders/data')).loadReminders();

describe('lecture des cartes du tableau', () => {
  it('ne lit la marque que pour un projet qui a une carte candidate datée', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)] }, { id: 'b', def: boardMethod_1_2_0, items: [item('2', 'b', 'carte', {})] }, { id: 'c', def: simpleMethod, items: [item('3', 'c', 'action', { echeance: '2026-10-01' })] }] });
    const r = await load();
    expect(calls.filter((m) => m === 'board.getDone')).toHaveLength(1);
    expect(r.boardProjects.map((p) => p.id)).toEqual(['a']);
    expect(r.boardProjects[0]!.doneIds).toEqual(new Set());
  });

  it('garde les cartes retenues et datées (référence, titre, date, responsable), pas les autres champs', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', { ...TODAY_CARD, description: 'SECRET', responsable: 'Camille' })] }] });
    const r = await load();
    const [c] = r.boardProjects[0]!.items;
    expect(c!.fields).toEqual({ ...TODAY_CARD, responsable: 'Camille' });
    expect(JSON.stringify(r.boardProjects)).not.toContain('SECRET');
    expect([c!.ref, c!.title]).toEqual(['C-1', 'Titre 1']);
  });

  it('marque cochée : relevée dans doneIds', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)], done: [{ itemId: '1', doneAt: 't' }] }] });
    expect((await load()).boardProjects[0]!.doneIds).toEqual(new Set(['1']));
  });

  it('droit de lire la marque absent : aucun appel de board.getDone, projet compté parmi les sautés, aucune carte rappelée', async () => {
    impl = world({ team: true, projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)], mayDone: false }] });
    const r = await load();
    expect(calls).not.toContain('board.getDone');
    expect(r.skipped.doneUnread).toBe(1);
    expect(r.boardProjects[0]!.doneIds).toBeNull(); // marque non lue, jamais prise pour « aucune cochée »
    expect(r.skipped.projects).toBe(0);
  });

  it('projet déjà sauté faute de lire les éléments : compté une seule fois, aucune lecture de la marque', async () => {
    impl = world({ team: true, projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)], mayItems: false, mayDone: false }] });
    const r = await load();
    expect(r.skipped).toMatchObject({ projects: 1 });
    expect(r.skipped.doneUnread).toBeUndefined();
    expect(r.boardProjects).toEqual([]);
    expect(calls).not.toContain('board.getDone');
  });

  it('une lecture de la marque en échec est comptée, jamais une exception', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)], done: new Error('base illisible') }] });
    const r = await load();
    expect(r.skipped.doneUnread).toBe(1);
    expect(r.boardProjects[0]!.doneIds).toBeNull();
  });

  it('projets copie ignorés ; élément supprimé non rendu par la liste ; type à étapes jamais retenu', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)], copy: true }, { id: 'b', def: simpleMethod, items: [item('2', 'b', 'action', { echeance: '2026-10-01' })] }] });
    const r = await load();
    expect(r.boardProjects).toEqual([]);
    expect(calls).not.toContain('board.getDone');
  });
});

describe('le résultat existant ne change pas', () => {
  it('le champ « reminders » est identique, avec ou sans données de tableau', async () => {
    const steps = { id: 's', def: simpleMethod, items: [item('9', 's', 'action', { echeance: '2026-10-01' })] };
    impl = world({ projects: [steps] });
    const sans = await load();
    impl = world({ projects: [steps, { id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)] }] });
    const avec = await load();
    expect(JSON.stringify(avec.reminders)).toBe(JSON.stringify(sans.reminders));
    expect(avec.skipped).toEqual(sans.skipped);
    expect(sans.boardProjects).toEqual([]);
  });

  it('« Me prévenir » ne relit rien : le délai s’applique sur les cartes déjà chargées', async () => {
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', { echeance: '2026-11-05' })] }] });
    const r = await load();
    const { computeBoardCardReminders } = await import('../../src/core/reminders/board-cards');
    const before = calls.length;
    expect(computeBoardCardReminders(r.boardProjects, '2026-10-30', 3).total).toBe(0);
    expect(computeBoardCardReminders(r.boardProjects, '2026-10-30', 7).total).toBe(1);
    expect(calls.length).toBe(before);
  });
});

describe('chargements', () => {
  it('une lecture dépassée ne laisse aucun état et change de compte : rien de l’ancien', async () => {
    const { loadReminders, cancelReminders } = await import('../../src/renderer/features/reminders/data');
    impl = world({ projects: [{ id: 'a', def: boardMethod_1_2_0, items: [item('1', 'a', 'carte', TODAY_CARD)] }] });
    const first = loadReminders();
    const second = loadReminders();
    await expect(first).rejects.toMatchObject({ name: 'SupersededLoadError' });
    expect((await second).boardProjects).toHaveLength(1);
    const third = loadReminders();
    cancelReminders();
    await expect(third).rejects.toMatchObject({ name: 'SupersededLoadError' });
  });

  it('liste des projets illisible : aucun projet de tableau', async () => {
    impl = (m) => (m === 'access.status' ? { team: true } : m === 'access.myPermissions' ? { account: null, capabilities: [] } : null);
    const r = await load();
    expect(r.boardProjects).toEqual([]);
    expect(r.skipped.list).toBe(true);
  });
});
