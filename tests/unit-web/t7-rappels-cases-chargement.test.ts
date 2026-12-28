/**
 * T7, étape 11 bis (D-112, D-127) — le chargeur des rappels lit `checklist.counts` : droit lu sans trace avant tout appel,
 * lecture partielle sans texte ni nombre d'une case non lue, cartes terminées ou archivées exclues, `reminders` et `boardProjects`
 * identiques avec ou sans cases. `call` simulé ; échéances fixes très anciennes ou très lointaines (aucun essai ne dépend du jour).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { simpleMethod } from '../../src/core/methods/builtin';

type Fn = (method: string, params?: Record<string, unknown>) => unknown;
let impl: Fn = () => null;
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => ({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => {
    calls.push(method);
    return impl(method, params);
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

const PAST = '2000-01-01';
const FUTURE = '2999-01-01';
const item = (id: string, extra: Record<string, unknown> = {}) => ({
  id, projectId: 'a', typeKey: 'action', ref: `A-${id}`, title: `Titre ${id}`, state: 'a_faire', fields: {}, phase: null,
  origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null, ...extra,
});

interface W {
  team?: boolean;
  mayCounts?: boolean;
  counts?: Record<string, { done: number; total: number; nextDue: string | null; dues: string[] }>;
  done?: string[];
  archived?: string[];
  countsFail?: boolean;
}
function world(w: W): Fn {
  return (method) => {
    switch (method) {
      case 'access.status':
        return { team: !!w.team };
      case 'access.myPermissions': {
        const caps = ['projects.get', 'items.list', 'phases.overview', 'board.getDone', 'board.getArchive', ...(w.mayCounts === false ? [] : ['checklist.counts'])];
        return { capabilities: [{ method: 'projects.list', decision: 'always' }, ...caps.map((m) => ({ method: m, decision: 'always' }))] };
      }
      case 'followups.projects':
        return [];
      case 'projects.list':
        return [{ id: 'a', name: 'Projet a' }];
      case 'projects.get':
        return { project: { id: 'a' }, method: { definition: simpleMethod } };
      case 'items.list':
        return [...['1', '2', '3'].map((id) => item(id)), item('4', { deletedAt: 't' })];
      case 'checklist.counts':
        if (w.countsFail) throw new Error('boom');
        return { projectId: 'a', counts: w.counts ?? {} };
      case 'board.getDone':
        return { projectId: 'a', done: (w.done ?? []).map((itemId) => ({ itemId, doneAt: 't' })) };
      case 'board.getArchive':
        return { projectId: 'a', cards: (w.archived ?? []).map((itemId) => ({ itemId })), columns: [] };
      default:
        return null;
    }
  };
}
const c = (dues: string[]) => ({ done: 0, total: dues.length, nextDue: dues[0] ?? null, dues });
beforeEach(() => {
  calls.length = 0;
});
const load = async () => (await import('../../src/renderer/features/reminders/data')).loadReminders();

describe('lecture des cases en retard', () => {
  it('rend les cartes qui ont une case passée, avec référence, titre et échéances, jamais un texte de case', async () => {
    impl = world({ counts: { '1': c([PAST, FUTURE]), '2': c([FUTURE]), '4': c([PAST]) } });
    const r = await load();
    expect(r.caseProjects).toEqual([{ id: 'a', name: 'Projet a', cards: [{ id: '1', ref: 'A-1', title: 'Titre 1', dues: [PAST, FUTURE] }] }]);
  });

  it('cartes terminées ou archivées exclues', async () => {
    impl = world({ counts: { '1': c([PAST]), '2': c([PAST]), '3': c([PAST]) }, done: ['1'], archived: ['2'] });
    const r = await load();
    expect(r.caseProjects[0]!.cards.map((x) => x.id)).toEqual(['3']);
  });

  it('une case d’une action terminée ou annulée n’attend plus rien : exclue comme une carte cochée', async () => {
    const base = world({ counts: { '1': c([PAST]), '2': c([PAST]), '3': c([PAST]) } });
    impl = (method, params) => (method === 'items.list' ? [item('1', { state: 'terminee' }), item('2', { state: 'annulee' }), item('3', { state: 'en_cours' })] : base(method, params));
    const r = await load();
    expect(r.caseProjects[0]!.cards.map((x) => x.id)).toEqual(['3']);
  });

  it('lecture en échec : pas de ligne, pas de levée, le reste du chargement est intact', async () => {
    impl = world({ countsFail: true });
    const r = await load();
    expect(r.caseProjects).toEqual([]);
    expect(r.skipped.failed).toBe(0);
  });

  it('lecture partielle : une carte absente de counts (non lue) n’apparaît pas', async () => {
    impl = world({ counts: { '2': c([PAST]) } }); // le serveur n'a rendu que la carte 2
    const r = await load();
    expect(r.caseProjects[0]!.cards.map((x) => x.id)).toEqual(['2']);
  });

  it('sans case en retard : ni archive ni marque « Terminé » lues pour elles', async () => {
    impl = world({ counts: { '1': c([FUTURE]) } });
    const r = await load();
    expect(calls).not.toContain('board.getDone');
    expect(calls).not.toContain('board.getArchive');
    expect(r.caseProjects).toEqual([]);
  });

  it('`reminders` et `boardProjects` sont identiques avec ou sans cases', async () => {
    impl = world({ counts: {} });
    const sans = await load();
    impl = world({ counts: { '1': c([PAST]), '3': c([PAST]) } });
    const avec = await load();
    expect(avec.reminders).toEqual(sans.reminders);
    expect(avec.boardProjects).toEqual(sans.boardProjects);
    expect(avec.skipped).toEqual(sans.skipped);
  });
});
