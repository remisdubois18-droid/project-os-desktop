/**
 * Masquage des résultats selon les droits (MC19-K-8, choix de la coordination, réversible : protection des données par
 * défaut). Logique pure : un objet d'un projet que le compte ne peut pas lire est remplacé par « élément d'un projet non
 * accessible » (référence, titre, projet, type, statut, dates) ; un conflit qui le nomme est remplacé par un texte neutre.
 * Appliqué au graphe des dépendances (`portfolio.dependencies`, et l'export `.vsdx` qui en est tiré).
 */
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../contracts/api/portfolio';

export const MASKED_ITEM_LABEL = 'élément d’un projet non accessible';
export const MASKED_PROJECT_LABEL = 'projet non accessible';

function maskEnd(end: DependencyEnd): DependencyEnd {
  return { ...end, ref: '—', title: MASKED_ITEM_LABEL, typeLabel: '', stateLabel: null, category: null, start: null, due: null, projectName: MASKED_PROJECT_LABEL };
}

/** Graphe des dépendances dont les extrémités illisibles par le compte sont masquées. Rien n'est retiré (le lien existe). */
export function maskDependencyOverview(overview: DependencyOverview, readsProject: (projectId: string) => boolean): DependencyOverview {
  const readable = new Map<string, boolean>();
  const reads = (projectId: string) => {
    if (!readable.has(projectId)) readable.set(projectId, readsProject(projectId));
    return readable.get(projectId)!;
  };
  const edges = overview.edges.map((e): DependencyEdge => {
    const down = reads(e.downstream.projectId);
    const up = reads(e.upstream.projectId);
    if (down && up) return e;
    return {
      ...e,
      downstream: down ? e.downstream : maskEnd(e.downstream),
      upstream: up ? e.upstream : maskEnd(e.upstream),
      conflicts: e.conflicts.map((c) => ({ kind: c.kind, message: `Conflit de dépendance avec un ${MASKED_ITEM_LABEL}.` })),
      createdBy: down ? e.createdBy : '—',
    };
  });
  return { ...overview, edges };
}
