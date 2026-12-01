/**
 * Masquage des résultats selon les droits (MC19-K-8, choix de la coordination, réversible : protection des données par
 * défaut). Logique pure : un objet que le compte ne voit pas en clair est remplacé par « élément d'un projet non
 * accessible » (référence, titre, projet, type, statut, dates) ; un conflit qui le nomme est remplacé par un texte neutre.
 * Étape 1b d'EQUIPE-DROITS (R-48) : sur une arête dont l'autre extrémité est en clair et d'un autre projet, il est seulement
 * réduit à sa référence, son titre et son état (`reduceEnd`).
 * Appliqué au graphe des dépendances (`portfolio.dependencies`, et l'export `.vsdx` qui en est tiré).
 */
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../contracts/api/portfolio';
import { dependencyConflicts, replacementEnd } from '../portfolio/dependencies';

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
 * Extrémité réduite (EQUIPE-DROITS, étape 1b ; fiche UC08 § 3.5 ; R-48 Q-12 et Q-13 : « on en voit le titre et l'état ») : la
 * référence, le titre, l'état (`stateLabel`, `category`) et l'indicateur « supprimé » de l'objet, c'est-à-dire le contenu de la
 * charge D8 qu'une copie montre déjà ; ni type, ni dates, ni nom ni statut de projet (valeurs neutres de `maskEnd`). Forme
 * `nature: 'replacement'`, non ouvrable, construite par `replacementEnd` (rendu déjà connu de l'écran et de l'export, sans contrat
 * nouveau).
 */
function reduceEnd(end: DependencyEnd): DependencyEnd {
  return replacementEnd({ itemId: end.itemId, projectId: end.projectId, ref: end.ref, title: end.title, stateLabel: end.stateLabel, category: end.category, deleted: end.deleted, computedAt: '' });
}

/**
 * Graphe des dépendances dont les extrémités que le compte ne voit pas en clair sont réduites ou masquées. Rien n'est retiré (le
 * lien existe). Le prédicat décide **par extrémité** (règle de la coordination MC21-K-1, MC21-K-2) ; il est appelé une fois par objet.
 * Étape 1b (fiche UC08 § 3.5, points (2) et (3)) :
 * - une extrémité qui n'est pas en clair, d'un **autre projet** que l'extrémité en clair de la même arête, est **réduite**
 *   (`reduceEnd`) et non plus masquée ; les conflits de l'arête sont **recalculés** sur les extrémités rendues
 *   (`dependencyConflicts`, comme sur une copie : pour un amont réduit, supprimé ou annulé seulement, jamais un retard ni une date) ;
 * - une arête **sans extrémité en clair**, ou dont l'extrémité qui n'est pas en clair est du **même projet** que l'autre, reste
 *   **masquée** (`maskEnd`, MC24-K-1) : R-48 porte sur la dépendance d'un élément vu vers un autre projet.
 * Dès qu'une arête change, les arêtes sont retriées comme le module les trie (`buildEdges` : conflits d'abord, puis référence de
 * l'aval) sur les valeurs **rendues**, et `conflictCount` est recompté : ni la place d'une arête ni le total ne disent un conflit
 * qui n'est plus rendu. Vue sans changement : rendue telle quelle.
 * Limite écrite (MC21-K-4) : le genre d'un conflit (amont en retard, supprimé…) reste sur un lien masqué, seul son
 * texte est neutre (le genre fait partie du contrat de la coordination ; l'onglet et le fichier ne l'affichent pas).
 */
export function maskDependencyOverview(overview: DependencyOverview, readsEnd: (end: DependencyEnd) => boolean): DependencyOverview {
  const readable = new Map<string, boolean>();
  const reads = (end: DependencyEnd) => {
    if (!readable.has(end.itemId)) readable.set(end.itemId, readsEnd(end));
    return readable.get(end.itemId)!;
  };
  let changed = false;
  const edges = overview.edges.map((e): DependencyEdge => {
    const down = reads(e.downstream);
    const up = reads(e.upstream);
    if (down && up) return e;
    changed = true;
    if (down !== up && e.downstream.projectId !== e.upstream.projectId) {
      const downstream = down ? e.downstream : reduceEnd(e.downstream);
      const upstream = up ? e.upstream : reduceEnd(e.upstream);
      return { ...e, downstream, upstream, conflicts: dependencyConflicts(downstream, upstream, overview.today), createdBy: down ? e.createdBy : '—' };
    }
    return {
      ...e,
      downstream: down ? e.downstream : maskEnd(e.downstream),
      upstream: up ? e.upstream : maskEnd(e.upstream),
      conflicts: e.conflicts.map((c) => ({ kind: c.kind, message: `Conflit de dépendance avec un ${MASKED_ITEM_LABEL}.` })),
      createdBy: down ? e.createdBy : '—',
    };
  });
  if (!changed) return overview;
  edges.sort((a, b) => Number(b.conflicts.length > 0) - Number(a.conflicts.length > 0) || a.downstream.ref.localeCompare(b.downstream.ref, 'fr', { numeric: true }));
  return { ...overview, edges, conflictCount: edges.filter((e) => e.conflicts.length > 0).length };
}
