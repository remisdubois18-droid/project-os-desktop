/**
 * Graphe des dépendances pour l'export `.vsdx` (L-13 (2) ; écrivain pur de L, action de la coordination) : chaque objet
 * devient une forme, chaque dépendance un lien fléché de l'amont (nécessaire) vers l'aval (qui en dépend), dans l'ordre
 * des dépendances lues. Libellé : référence et titre, nom du projet quand le graphe couvre plusieurs projets, objet
 * supprimé signalé. Un lien en conflit porte le nombre de conflits ; leur explication reste dans l'onglet. Un titre long
 * est coupé seul : la référence, le projet et « [supprimé] » restent toujours lisibles (MC18-VSDX-3). Une extrémité de
 * remplacement (charge servie par le lien, L5-4) ou réduite (objet non lu d'un autre projet, étape 1b d'EQUIPE-DROITS) est une
 * forme borne : sa charge seule, « non consultable ici » en place du projet — jamais de nom ni de statut de projet cible (§6,
 * REP-20261009-1030).
 */
import type { DependencyEnd, DependencyOverview } from '../contracts/api/portfolio';
import { MASKED_ITEM_LABEL, isMaskedEnd } from '../access/masking';
import { REPLACEMENT_END_LABEL } from './dependencies';
import { VSDX_LIMITS, type VsdxGraph, type VsdxNode } from '../formats/vsdx-writer';

const oneLine = (t: string) => t.replace(/\s+/g, ' ').trim();

export function dependencyGraph(overview: DependencyOverview, title: string): VsdxGraph {
  const projects = new Set<string>();
  for (const e of overview.edges) projects.add(e.downstream.projectId).add(e.upstream.projectId);
  const several = projects.size > 1;
  const label = (end: DependencyEnd) => {
    // Extrémité masquée (projet que le compte ne lit pas, MC19-K-8) : le seul libellé neutre, sans référence ni projet.
    // Reconnue aussi à sa référence « — » : un vrai objet a toujours une référence `préfixe-numéro` (MC20-COORD-1).
    if (isMaskedEnd(end)) return MASKED_ITEM_LABEL;
    const head = `${oneLine(end.ref)} — `;
    // Extrémité de remplacement : la charge D8 seule, marquée — pas de nom de projet cible (la charge n'en porte pas).
    const tail = `${end.nature === 'replacement' ? ` (${REPLACEMENT_END_LABEL})` : several ? ` (${oneLine(end.projectName)})` : ''}${end.deleted ? ' [supprimé]' : ''}`;
    const room = Math.max(1, VSDX_LIMITS.labelChars - head.length - tail.length);
    const title = oneLine(end.title);
    return `${head}${title.length > room ? `${title.slice(0, Math.max(1, room - 1))}…` : title}${tail}`;
  };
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
