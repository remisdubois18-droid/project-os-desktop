/**
 * Graphe des dépendances pour l'export `.vsdx` (L-13 (2) ; écrivain pur de L, action de la coordination) : chaque objet
 * devient une forme, chaque dépendance un lien fléché de l'amont (nécessaire) vers l'aval (qui en dépend), dans l'ordre
 * des dépendances lues. Libellé : référence et titre, nom du projet quand le graphe couvre plusieurs projets, objet
 * supprimé signalé. Un lien en conflit porte le nombre de conflits ; leur explication reste dans l'onglet.
 */
import type { DependencyEnd, DependencyOverview } from '../contracts/api/portfolio';
import type { VsdxGraph, VsdxNode } from '../formats/vsdx-writer';

export function dependencyGraph(overview: DependencyOverview, title: string): VsdxGraph {
  const projects = new Set<string>();
  for (const e of overview.edges) projects.add(e.downstream.projectId).add(e.upstream.projectId);
  const several = projects.size > 1;
  const label = (end: DependencyEnd) =>
    `${end.ref} — ${end.title}${several ? ` (${end.projectName})` : ''}${end.deleted ? ' [supprimé]' : ''}`;
  const nodes = new Map<string, VsdxNode>();
  const add = (end: DependencyEnd) => {
    if (!nodes.has(end.itemId)) nodes.set(end.itemId, { id: end.itemId, label: label(end) });
  };
  const edges = overview.edges.map((e) => {
    add(e.upstream);
    add(e.downstream);
    const n = e.conflicts.length;
    return { from: e.upstream.itemId, to: e.downstream.itemId, ...(n ? { label: n === 1 ? '1 conflit' : `${n} conflits` } : {}) };
  });
  return { title, nodes: [...nodes.values()], edges };
}
