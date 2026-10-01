/**
 * Masquage du graphe des dépendances (MC19-K-8, MC20-K-2) : extrémité d'un projet illisible sans référence, titre,
 * projet, type, statut, dates, statut du projet ni indicateur « supprimé » ; prédicat `isMaskedEnd`.
 */
import { describe, expect, it } from 'vitest';
import { isMaskedEnd, maskDependencyOverview } from '../../src/core/access';
import type { DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';

const end = (projectId: string, over: Partial<DependencyEnd> = {}): DependencyEnd => ({
  itemId: `i-${projectId}`,
  ref: 'A-1',
  title: `Objet de ${projectId}`,
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'À faire',
  category: 'todo',
  start: '2026-10-01',
  due: '2026-10-10',
  projectId,
  projectName: `Projet ${projectId}`,
  projectStatus: 'active',
  ...over,
});

const overview = (up: DependencyEnd): DependencyOverview => ({
  today: '2026-10-01',
  projectId: 'alpha',
  edges: [{ linkId: 'l1', linkProjectId: 'alpha', downstream: end('alpha'), upstream: up, crossProject: true, conflicts: [{ kind: 'upstream_deleted', message: 'B-1 « Secret » supprimé' }], createdAt: '2026-10-01T00:00:00Z', createdBy: 'Camille' }],
  conflictCount: 1,
  rules: [],
});

describe('masquage du graphe des dépendances', () => {
  it('extrémité illisible : valeurs neutres (statut du projet, supprimé) ; prédicat ; extrémité lisible intacte', () => {
    const out = maskDependencyOverview(overview(end('beta', { projectStatus: 'closed', deleted: true, title: 'Secret', ref: 'B-1' })), (p) => p === 'alpha');
    const e = out.edges[0]!;
    expect(e.upstream).toMatchObject({ ref: '—', title: 'élément d’un projet non accessible', projectName: 'projet non accessible', projectStatus: 'active', deleted: false, stateLabel: null, start: null, due: null });
    expect(isMaskedEnd(e.upstream)).toBe(true);
    expect(isMaskedEnd(e.downstream)).toBe(false);
    expect(e.downstream.title).toBe('Objet de alpha');
    expect(JSON.stringify(e)).not.toMatch(/Secret|B-1|closed/);
  });
});
