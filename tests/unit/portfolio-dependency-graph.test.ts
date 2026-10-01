/**
 * L-13 (2) : graphe des dépendances pour l'export `.vsdx` (`core/portfolio/dependency-graph.ts`) : une forme par
 * objet, un lien fléché de l'amont vers l'aval, libellés (projet si plusieurs, objet supprimé), conflits comptés.
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import { vsdxParts } from '../../src/core/formats/vsdx-writer';
import { dependencyGraph } from '../../src/core/portfolio/dependency-graph';

const end = (itemId: string, ref: string, title: string, projectId = 'p1', projectName = 'Infrastructure', deleted = false): DependencyEnd => ({
  itemId, ref, title, deleted, typeLabel: 'Action', stateLabel: null, category: null, start: null, due: null, projectId, projectName, projectStatus: 'active',
});
const edge = (linkId: string, downstream: DependencyEnd, upstream: DependencyEnd, conflicts = 0): DependencyEdge => ({
  linkId, linkProjectId: downstream.projectId, downstream, upstream, crossProject: downstream.projectId !== upstream.projectId,
  conflicts: Array.from({ length: conflicts }, () => ({ kind: 'upstream_overdue' as const, message: 'm' })), createdAt: '2026-10-01T00:00:00.000Z', createdBy: 'x',
});
const overview = (edges: DependencyEdge[]): DependencyOverview => ({ today: '2026-10-01', projectId: null, edges, conflictCount: 0, rules: [] });

describe('graphe des dépendances (export .vsdx)', () => {
  it('une forme par objet, dans l’ordre de lecture ; lien de l’amont vers l’aval ; libellés sans projet pour un seul projet', () => {
    const a = end('a', 'A-1', 'Commander');
    const b = end('b', 'A-2', 'Installer');
    const c = end('c', 'A-3', 'Recetter');
    const g = dependencyGraph(overview([edge('l1', b, a), edge('l2', c, b), edge('l3', c, a)]), 'Dépendances — Infrastructure');
    expect(g.title).toBe('Dépendances — Infrastructure');
    expect(g.nodes).toEqual([
      { id: 'a', label: 'A-1 — Commander' },
      { id: 'b', label: 'A-2 — Installer' },
      { id: 'c', label: 'A-3 — Recetter' },
    ]);
    expect(g.edges).toEqual([
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'a', to: 'c' },
    ]);
    // Le graphe est accepté par l'écrivain de L (identifiants uniques, extrémités connues).
    expect(() => vsdxParts(g)).not.toThrow();
  });

  it('plusieurs projets : nom du projet dans chaque libellé ; objet supprimé signalé ; conflits comptés sur le lien', () => {
    const up = end('u', 'I-4', 'Installer les serveurs', 'p1', 'Infrastructure', true);
    const down = end('d', 'M-2', 'Basculer la messagerie', 'p2', 'Messagerie');
    const other = end('o', 'M-3', 'Former', 'p2', 'Messagerie');
    const g = dependencyGraph(overview([edge('l1', down, up, 2), edge('l2', other, down, 1)]), 'Dépendances du portefeuille');
    expect(g.nodes.map((n) => n.label)).toEqual([
      'I-4 — Installer les serveurs (Infrastructure) [supprimé]',
      'M-2 — Basculer la messagerie (Messagerie)',
      'M-3 — Former (Messagerie)',
    ]);
    expect(g.edges).toEqual([
      { from: 'u', to: 'd', label: '2 conflits' },
      { from: 'd', to: 'o', label: '1 conflit' },
    ]);
  });

  it('titre long : coupé seul, la référence, le projet et « [supprimé] » restent (MC18-VSDX-3)', () => {
    const up = end('u', 'I-4', `${'Installer les serveurs '.repeat(30)}fin`, 'p1', 'Infrastructure', true);
    const down = end('d', 'M-2', 'Basculer', 'p2', 'Messagerie');
    const g = dependencyGraph(overview([edge('l1', down, up)]), 'T');
    const label = g.nodes[0]!.label;
    expect(label.length).toBeLessThanOrEqual(300);
    expect(label.startsWith('I-4 — Installer les serveurs')).toBe(true);
    expect(label.endsWith('… (Infrastructure) [supprimé]')).toBe(true);
    // Le libellé n'est plus recoupé par l'écrivain (borne de 300 caractères) : ce qui est écrit est ce qui est lu.
    expect(vsdxParts(g).find((p) => p.name === 'visio/pages/page1.xml')!.data).toContain('(Infrastructure) [supprimé]');
  });

  it('aucune dépendance : graphe vide (le module refuse l’export avant l’écriture)', () => {
    expect(dependencyGraph(overview([]), 'T')).toEqual({ title: 'T', nodes: [], edges: [] });
  });
});
