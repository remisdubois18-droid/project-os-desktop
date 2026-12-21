/**
 * Phrases de la fenêtre « Rechercher » (T10, choix 9) : chaque phrase est comparée au comportement par un essai
 * (`tests/unit-web/t10-recherche-textes.test.ts`). Mots simples : ni « synchronisation », ni « index », ni « requête », ni « SQL »,
 * ni « jeton ». Pluriels par `plural`, jamais « (s) ».
 */
import type { SearchKind, SearchState } from '../../../core/contracts/api/search';
import type { SearchSort } from '../../../core/domain/search-rank';
import { SEARCH_TOO_SHORT } from '../../../core/domain/search-text';
import { plural } from '../../components/text';

/** S8 (D-444) : une seule entrée pour chercher, aller à un geste ou demander à l'assistant. */
export const SEARCH_BUTTON = 'Rechercher ou demander';
export const SEARCH_TITLE = 'Rechercher ou demander';
/** NOV-16 (audit du 21/12/2026) : exemples dans les mots d'une personne qui débute. */
export const SEARCH_INTRO = 'Écrivez ce que vous voulez faire (« ajouter une tâche », « budget », « aide ») ou ce que vous cherchez.';
/** NOV-16 : cases et ordre repliés sous ce lien, après les résultats. */
export const SEARCH_MORE_CRITERIA = 'Plus de critères';
export const GESTURES_HEAD = 'Aller à';
export const gesturesCountText = (n: number): string => `${plural(n, 'geste proposé', 'gestes proposés')}, aucun élément trouvé.`;
export const ELEMENTS_HEAD = 'Éléments trouvés';
export const ASK_ASSISTANT = 'Demander à l’assistant';
export const ASK_ASSISTANT_NOTE = 'La question est recopiée dans l’assistant : vous la relisez et voyez ce qui part avant de l’envoyer.';
export const SEARCH_ARCHIVED_LABEL = 'Chercher aussi dans les éléments archivés';
export const SEARCH_TRASH_LABEL = 'Chercher aussi dans la corbeille';
export const SEARCH_SORT_LABEL = 'Ordre des résultats';
export const SEARCH_NOT_KEPT = 'Rien de ce que vous cherchez n’est gardé.';
export const SEARCH_CAPPED = 'Affinez votre recherche pour voir la suite.';
/** Audit du 2026-12-16, FUN-N22 : ce que cette fenêtre ne cherche pas, et où le chercher. */
export const SEARCH_REQUESTS_NOTE = 'Les demandes reçues (avant tout projet) se cherchent dans la rubrique « Demandes ».';
export const SEARCH_TOO_SHORT_MESSAGE = SEARCH_TOO_SHORT;
export const SEARCH_LOADING = 'Recherche en cours…';
export const SEARCH_ERROR = 'La recherche n’a pas pu se faire. Réessayez.';
export const SEARCH_DENIED = 'Votre compte ne peut pas chercher ici.';
export const SEARCH_NO_ACCOUNT = 'Choisissez d’abord votre compte pour chercher.';
export const SEARCH_MORE = 'Voir la suite';
export const SEARCH_DRAFT_REFUSAL = 'Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat.';
export const SEARCH_ALSO = 'Vous pouvez aussi chercher dans les archivées et dans la corbeille.';
export const SEARCH_PLACEHOLDER_HINT = 'Tapez au moins deux lettres.';

export const STATE_LABEL: Record<Exclude<SearchState, null>, string> = { archived: 'Archivée', trash: 'Dans la corbeille' };

/**
 * « Documents » (mandat D-288, X-S) : versions des documents, ajoutées en fin ; jamais proposées dans un espace d'équipe.
 * « Pièces jointes » (audit FUN-09, D-322) : pièces des cartes et des réunions, ajoutées en fin.
 */
/** D-422 (UX-N14) : la famille « card » s'appelle « Éléments » (actions, marchés, décisions… et cartes du tableau). */
export const KIND_LABEL: Record<SearchKind, string> = { project: 'Projets', card: 'Éléments', meeting: 'Réunions', comment: 'Commentaires', case: 'Cases à cocher', document: 'Documents', file: 'Pièces jointes' };
/** Ordre des familles à l'écran. */
export const KIND_ORDER: readonly SearchKind[] = ['project', 'card', 'meeting', 'comment', 'case', 'document', 'file'];

export const SORT_LABEL: Record<SearchSort, string> = {
  relevance: 'Les plus utiles d’abord',
  recent: 'Les plus récents',
  project: 'Par projet',
  title: 'Par titre',
};

/** « 12 résultats », « 1 résultat ». */
export function resultCountText(total: number): string {
  return plural(total, 'résultat', 'résultats');
}

/**
 * « Aucun résultat pour « … ». », suivi — seulement si une des deux cases est décochée — de la phrase fixe sur les archivées et la
 * corbeille, **sans aucun nombre**.
 */
export function noResultText(query: string, includeArchived: boolean, includeTrash: boolean): string {
  const base = `Aucun résultat pour « ${query.trim()} ».`;
  return !includeArchived || !includeTrash ? `${base} ${SEARCH_ALSO}` : base;
}
