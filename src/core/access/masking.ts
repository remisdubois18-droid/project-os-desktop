/**
 * Masquage des résultats selon les droits (MC19-K-8, choix de la coordination, réversible : protection des données par
 * défaut). Logique pure : un objet d'un projet que le compte ne peut pas lire est remplacé par « élément d'un projet non
 * accessible » (référence, titre, projet, type, statut, dates) ; un conflit qui le nomme est remplacé par un texte neutre.
 * Appliqué au graphe des dépendances (`portfolio.dependencies`, et l'export `.vsdx` qui en est tiré).
 */
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../contracts/api/portfolio';

export const MASKED_ITEM_LABEL = 'élément d’un projet non accessible';
export const MASKED_PROJECT_LABEL = 'projet non accessible';

/**
 * Extrémité masquée (MC20-K-2) : ni référence, ni titre, ni projet, ni type, ni statut, ni dates ; statut du projet et
 * indicateur « supprimé » remplacés par des valeurs neutres (« actif », non supprimé), qui n'apprennent rien.
 * Limite : les identifiants (objet, projet) restent, opaques, pour les liens du graphe.
 * La marque `nature: 'masked'` (lot L5-4) distingue cette règle neutre d'une extrémité de remplacement, qui montre sa
 * charge et n'est jamais masquée (L5-5).
 */
function maskEnd(end: DependencyEnd): DependencyEnd {
  return { ...end, ref: '—', title: MASKED_ITEM_LABEL, typeLabel: '', stateLabel: null, category: null, start: null, due: null, projectName: MASKED_PROJECT_LABEL, projectStatus: 'active', deleted: false, nature: 'masked' };
}

/**
 * Vrai si l'extrémité est masquée (MC20-K-2) : à employer par l'onglet et l'export pour n'afficher ni statut du projet
 * ni bouton vers un projet illisible. Reconnue par sa marque `nature` (lot L5-4) ou, à défaut, par le triplet neutre
 * (référence « — », libellés neutres) — une extrémité de remplacement porte une vraie référence et un vrai titre.
 */
export function isMaskedEnd(end: Pick<DependencyEnd, 'ref' | 'title' | 'projectName' | 'nature'>): boolean {
  return end.nature === 'masked' || (end.ref === '—' && end.title === MASKED_ITEM_LABEL && end.projectName === MASKED_PROJECT_LABEL);
}

/**
 * Graphe des dépendances dont les extrémités illisibles par le compte sont masquées. Rien n'est retiré (le lien existe).
 * Le prédicat décide **par extrémité** (règle de la coordination MC21-K-1, MC21-K-2) ; il est appelé une fois par objet.
 * Limite écrite (MC21-K-4) : le genre d'un conflit (amont en retard, supprimé…) reste sur un lien masqué, seul son
 * texte est neutre (le genre fait partie du contrat de la coordination ; l'onglet et le fichier ne l'affichent pas).
 */
export function maskDependencyOverview(overview: DependencyOverview, readsEnd: (end: DependencyEnd) => boolean): DependencyOverview {
  const readable = new Map<string, boolean>();
  const reads = (end: DependencyEnd) => {
    if (!readable.has(end.itemId)) readable.set(end.itemId, readsEnd(end));
    return readable.get(end.itemId)!;
  };
  const edges = overview.edges.map((e): DependencyEdge => {
    const down = reads(e.downstream);
    const up = reads(e.upstream);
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
