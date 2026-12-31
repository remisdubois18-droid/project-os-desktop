/** D-1514 (UXE-22) : « + Action » et « + Réunion » des pages communes. Le projet se choisit, sa fenêtre d'ajout s'ouvre au bon endroit. */
import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { addPlaceOf, addTargets } from '../../src/renderer/features/projects/AddInProject';
import { peekPlanning, requestPlanning, takePlanning } from '../../src/renderer/shell/menu/meeting-request';

const project = (id: string, more: Partial<ProjectSummary> = {}) => ({ id, name: `Projet ${id}`, status: 'active', deletedAt: null, ...more }) as unknown as ProjectSummary;
const nav = (tabs: { key: string; work?: { view: string; typeKey: string } }[]) => ({ projectId: 'p1', groups: [{ key: 'g', label: 'G', tabs: tabs.map((t) => ({ label: t.key, ...t })) }] });

describe('où s’ouvre l’ajout', () => {
  it('une action : la première liste d’actions, pas la première rubrique', () => {
    expect(addPlaceOf('task', nav([{ key: 'view:lots' }, { key: 'view:kanban', work: { view: 'kanban', typeKey: 'action' } }, { key: 'view:actions', work: { view: 'list', typeKey: 'action' } }]))).toEqual({ route: { kind: 'project', projectId: 'p1', tab: 'view:actions' }, typeKey: 'action' });
  });
  it('une réunion : sa rubrique ; rien quand la méthode n’en a pas', () => {
    expect(addPlaceOf('meeting', nav([{ key: 'tab:meetings' }]))?.route).toEqual({ kind: 'project', projectId: 'p1', tab: 'tab:meetings' });
    expect(addPlaceOf('meeting', nav([{ key: 'cockpit' }]))).toBeNull();
    expect(addPlaceOf('task', nav([{ key: 'cockpit' }]))).toBeNull();
  });
});

it('projets proposés : ceux où l’on peut écrire, le dernier ouvert d’abord', () => {
  const list = [project('b'), project('a'), project('copie', { copy: true } as Partial<ProjectSummary>), project('jeté', { deletedAt: 'x' } as Partial<ProjectSummary>), project('z')];
  expect(addTargets('task', list, ['z']).map((p) => p.id)).toEqual(['z', 'a', 'b']);
});

it('la demande de réunion ne vaut que pour son projet, et une seule fois', () => {
  requestPlanning('p1');
  expect(peekPlanning('p2')).toBeNull();
  expect(takePlanning('p1')).toBe(true);
  expect(takePlanning('p1')).toBeNull();
});
