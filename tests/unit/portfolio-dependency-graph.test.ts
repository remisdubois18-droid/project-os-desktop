/**
 * L-13 (2) : graphe des dépendances pour l'export `.vsdx` (`core/portfolio/dependency-graph.ts`) : une forme par
 * objet, un lien fléché de l'amont vers l'aval, libellés (projet si plusieurs, objet supprimé), conflits comptés.
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import { vsdxParts } from '../../src/core/formats/vsdx-writer';
import { dependencyGraph } from '../../src/core/portfolio/dependency-graph';
import { replacementEnd } from '../../src/core/portfolio/dependencies';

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

  it('extrémité de remplacement (L5-4) : sa charge seule, marquée, jamais le nom ni le statut du projet cible', () => {
    // Charge D8 servie par le lien (`link_ends`) — le projet cible n'y figure pas ; la forme borne le respecte.
    const up = replacementEnd({
      itemId: 'objet-de-b',
      projectId: 'p-beta',
      ref: 'B-12',
      title: 'Fournir le réseau',
      stateLabel: 'En cours',
      category: 'active',
      deleted: false,
      computedAt: '2026-10-08T12:00:00Z',
    });
    const down = end('a', 'A-1', 'Commander', 'p-alpha', 'Alpha');
    const g = dependencyGraph(overview([edge('l1', down, up)]), 'Dépendances du portefeuille');
    expect(g.nodes.map((n) => n.label)).toEqual(['B-12 — Fournir le réseau (non consultable ici)', 'A-1 — Commander (Alpha)']);
    expect(JSON.stringify(g)).not.toContain('Beta');
    expect(() => vsdxParts(g)).not.toThrow();
    // Charge « supprimée » : l'indicateur est gardé, la marque reste en place du projet.
    const gone = replacementEnd({ itemId: 'o2', projectId: 'p-beta', ref: 'B-13', title: 'Poser les baies', stateLabel: null, category: null, deleted: true, computedAt: '' });
    const g2 = dependencyGraph(overview([edge('l2', down, gone)]), 'T');
    expect(g2.nodes[0]!.label).toBe('B-13 — Poser les baies (non consultable ici) [supprimé]');
  });

  it('fiches liées qui ne se lisent pas (D-532) : une forme sans lien par projet, en tête, jamais coupée', () => {
    const lu = { ...overview([edge('l1', end('b', 'A-2', 'Installer'), end('a', 'A-1', 'Commander'))]), unreadable: [{ projectId: 'p1', projectName: 'Infrastructure', count: 2 }, { projectId: 'p2', projectName: 'M'.repeat(200), count: 1 }] };
    const g = dependencyGraph(lu, 'T');
    expect(g.nodes[0]!.label).toBe('2 fiches du projet « Infrastructure » ne se lisent pas : elles ne sont pas comptées.');
    expect(g.nodes[1]!.label.length).toBeLessThanOrEqual(300);
    expect(g.nodes.slice(2).map((n) => n.id)).toEqual(['a', 'b']);
    expect(g.edges).toEqual([{ from: 'a', to: 'b' }]);
    expect(() => vsdxParts(g)).not.toThrow();
  });

  it('aucune dépendance : graphe vide (le module refuse l’export avant l’écriture)', () => {
    expect(dependencyGraph(overview([]), 'T')).toEqual({ title: 'T', nodes: [], edges: [] });
  });
});
