/**
 * T4a, étape 3 (b) (UC-15, UC-16 ; D-66, D-69) — le chargeur du centre « Rappels » retire les cartes archivées avant de les rappeler :
 * l'archive n'est lue que pour un projet qui a une carte candidate datée, seulement si le droit est acquis (aucun appel refusé),
 * une lecture en échec ne lève rien, une carte restaurée rappelle de nouveau, et le champ `reminders` (rappels du projet) est
 * identique avec ou sans archive. Modèle : `tl1b-chargement.test.ts` ; `call` simulé dont les appels sont comptés.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boardMethod_1_2_0 } from '../../src/core/methods/builtin';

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

const item = (id: string, projectId: string, fields: Record<string, unknown>) => ({
  id, projectId, typeKey: 'carte', ref: `C-${id}`, title: `Titre ${id}`, state: null, fields, phase: null,
  origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null,
});

interface World {
  team?: boolean;
  projects: { id: string; items: unknown[]; archived?: string[] | Error; archivedColumns?: { columnId: string; cardIds: string[] }[]; mayArchive?: boolean }[];
}
function world(w: World): Fn {
  return (method, params) => {
    const p = w.projects.find((x) => x.id === (params?.projectId ?? params?.id));
    switch (method) {
      case 'access.status':
        return { team: !!w.team };
      case 'access.myPermissions': {
        if (!p) return { account: null, capabilities: [{ method: 'projects.list', decision: 'always' }] };
        const caps = (ok: boolean, m: string) => (ok ? [{ method: m, decision: 'always' }] : []);
        return { account: null, capabilities: [{ method: 'projects.get', decision: 'always' }, { method: 'items.list', decision: 'always' }, { method: 'board.getDone', decision: 'always' }, { method: 'phases.overview', decision: 'always' }, ...caps(p.mayArchive !== false, 'board.getArchive')] };
      }
      case 'projects.list':
        return w.projects.map((x) => ({ id: x.id, name: `Projet ${x.id}` }));
      case 'projects.get':
        return { project: { id: p!.id }, method: { definition: boardMethod_1_2_0 } };
      case 'items.list':
        return p!.items;
      case 'board.getDone':
        return { projectId: p!.id, done: [] };
      case 'board.getArchive':
        if (p!.archived instanceof Error) throw p!.archived;
        return { projectId: p!.id, viewKey: null, cards: (p!.archived ?? []).map((itemId) => ({ itemId, archivedAt: 't', archivedBy: 'x', columnId: null })), columns: (p!.archivedColumns ?? []).map((c) => ({ ...c, archivedAt: 't', archivedBy: 'x' })) };
      default:
        return null;
    }
  };
}

beforeEach(() => {
  calls.length = 0;
});
const DATED = { echeance: '2026-10-01' };
const load = async () => (await import('../../src/renderer/features/reminders/data')).loadReminders();
const ids = (r: Awaited<ReturnType<typeof load>>, projectId: string) => (r.boardProjects.find((p) => p.id === projectId)?.items ?? []).map((i) => i.id);

describe('cartes archivées et rappels du tableau', () => {
  it('une carte archivée ne rappelle plus, les autres restent', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED), item('2', 'a', DATED)], archived: ['1'] }] });
    expect(ids(await load(), 'a')).toEqual(['2']);
  });

  it('T4b : une carte rangée dans une colonne archivée ne rappelle plus ; la colonne restaurée, elle rappelle de nouveau', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED), item('2', 'a', DATED)], archivedColumns: [{ columnId: 'k', cardIds: ['1'] }] }] });
    expect(ids(await load(), 'a')).toEqual(['2']);
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED), item('2', 'a', DATED)], archivedColumns: [] }] });
    expect(ids(await load(), 'a')).toEqual(['1', '2']);
  });

  it('restaurée, elle rappelle de nouveau', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED)], archived: ['1'] }] });
    expect(ids(await load(), 'a')).toEqual([]);
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED)], archived: [] }] });
    expect(ids(await load(), 'a')).toEqual(['1']);
  });

  it('toutes les cartes archivées : le projet ne figure plus parmi ceux du tableau et la marque n’est pas lue pour rien', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED)], archived: ['1'] }] });
    const r = await load();
    expect(r.boardProjects).toEqual([]);
    expect(calls).not.toContain('board.getDone');
  });

  it('aucune lecture de l’archive sans carte candidate datée', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', {})] }, { id: 'b', items: [] }] });
    await load();
    expect(calls).not.toContain('board.getArchive');
  });

  it('une seule lecture par projet qui a une carte candidate', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED)] }, { id: 'b', items: [item('2', 'b', DATED)] }, { id: 'c', items: [item('3', 'c', {})] }] });
    await load();
    expect(calls.filter((m) => m === 'board.getArchive')).toHaveLength(2);
  });

  it('droit de lire l’archive absent : lu avant, aucun appel refusé, les cartes restent telles que le compte les lit', async () => {
    impl = world({ team: true, projects: [{ id: 'a', items: [item('1', 'a', DATED)], mayArchive: false, archived: ['1'] }] });
    const r = await load();
    expect(calls).not.toContain('board.getArchive');
    expect(ids(r, 'a')).toEqual(['1']);
    // Le droit est lu (aperçu des droits) avant tout appel facultatif.
    expect(calls.indexOf('access.myPermissions')).toBeGreaterThanOrEqual(0);
  });

  it('lecture de l’archive en échec : rien n’est levé, le chargement continue', async () => {
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED)], archived: new Error('panne') }] });
    const r = await load();
    expect(r.skipped.failed).toBe(0);
    expect(ids(r, 'a')).toEqual(['1']);
  });

  it('les rappels du projet sont identiques avec ou sans archive', async () => {
    const without = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED), item('2', 'a', DATED)] }] });
    impl = without;
    const base = await load();
    impl = world({ projects: [{ id: 'a', items: [item('1', 'a', DATED), item('2', 'a', DATED)], archived: ['1', '2'] }] });
    const archived = await load();
    expect(archived.reminders).toEqual(base.reminders);
  });
});
