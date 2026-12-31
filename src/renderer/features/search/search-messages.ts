/**
 * Phrases de la fenêtre « Rechercher » (T10, choix 9) : chaque phrase est comparée au comportement par un essai
 * (`tests/unit-web/t10-recherche-textes.test.ts`). Mots simples : ni « synchronisation », ni « index », ni « requête », ni « SQL »,
 * ni « jeton ». Pluriels par `plural`, jamais « (s) ».
 */
import type { SearchKind, SearchProjectState, SearchState } from '../../../core/contracts/api/search';
import type { SearchDueFilter, SearchStatusFilter } from '../../../core/domain/search-filters';
import type { SearchSort } from '../../../core/domain/search-rank';
import { SEARCH_TOO_SHORT } from '../../../core/domain/search-text';
import { plural } from '../../components/text';

/** S8 (D-444) : une seule entrée pour chercher, aller à un geste ou demander à l'assistant. */
export const SEARCH_BUTTON = 'Rechercher ou demander';
/** Ce qui reste affiché du bouton dans une petite fenêtre ; le nom lu ne change pas (D-1512). */
export const SEARCH_BUTTON_SHORT = 'Rechercher';
export const SEARCH_TITLE = 'Rechercher ou demander';
/** NOV-16 (audit du 21/12/2026) : exemples dans les mots d'une personne qui débute. */
export const SEARCH_INTRO = 'Écrivez ce que vous voulez faire (« ajouter une tâche », « budget », « aide ») ou ce que vous cherchez.';
/** NOV-16 : cases et ordre repliés sous ce lien, après les résultats. */
export const SEARCH_MORE_CRITERIA = 'Plus de critères';
export const GESTURES_HEAD = 'Aller à';
export const gesturesCountText = (n: number): string => `${plural(n, 'geste proposé', 'gestes proposés')}, aucun élément trouvé.`;
/** D-812 : aucun geste ne répond à tous les mots ; les plus proches sont proposés, et c'est dit. */
export const CLOSE_GESTURES_HEAD = 'Au plus proche';
export const closeGesturesText = (query: string): string => `Rien ne répond exactement à « ${query.trim()} ». Voici le plus proche.`;
/** D-813 : la même demande, cherchée dans le guide complet de l'Aide. */
export const SEARCH_GUIDE = 'Rechercher dans le guide';
export const ASK_ASSISTANT = 'Demander à l’assistant';
export const ASK_ASSISTANT_NOTE = 'La question est recopiée dans l’assistant : vous la relisez et voyez ce qui part avant de l’envoyer.';
export const SEARCH_ARCHIVED_LABEL = 'Chercher aussi dans les éléments archivés et les projets clôturés';
export const SEARCH_TRASH_LABEL = 'Chercher aussi dans la corbeille';
export const SEARCH_SORT_LABEL = 'Ordre des résultats';
export const SEARCH_NOT_KEPT = 'Seules les recherches que vous enregistrez sont gardées.';
export const SEARCH_CAPPED = 'Affinez votre recherche pour voir la suite.';
/** Audit du 2026-12-16, FUN-N22 : ce que cette fenêtre ne cherche pas, et où le trouver (noms des rubriques comme à l'écran). */
export const SEARCH_REQUESTS_NOTE = 'Les demandes, les rapports, les programmes et les objectifs ne se cherchent pas ici. Ouvrez « Demandes », « Rapports » ou « Programmes et objectifs ».';
/* ---- Critères et recherches enregistrées (D-600) ---- */
export const ANY_TYPE = 'Tous les types';
export const ANY_STATUS = 'Tous les statuts';
export const ANYONE = 'Tout le monde';
export const ANY_DUE = 'Toutes les dates';
export const GONE_PROJECT = 'Projet absent de la liste (supprimé ?)';
export const UNREAD_PROJECT = 'Projet choisi';
export const ANY_PROJECT = 'Tous les projets';
export const STATUS_LABEL: Record<SearchStatusFilter, string> = { open: 'À faire ou en cours', blocked: 'Bloqué', late: 'En retard', done: 'Terminé' };
export const DUE_LABEL: Record<SearchDueFilter, string> = { today: 'Aujourd’hui', days7: 'Dans les 7 jours', week: 'Cette semaine', month: 'Ce mois-ci', none: 'Sans date' };
export const ME_LABEL = 'Moi';
export const NOBODY_LABEL = 'Sans responsable';
export const WITHOUT_LABEL = 'Sans les mots';
export const CLEAR_CRITERIA = 'Tout effacer';
export const CRITERIA_LABEL = 'Critères de recherche';
export const SAVED_HEAD = 'Mes recherches';
export const READY_HEAD = 'Recherches prêtes';
export const SAVE_SEARCH = 'Enregistrer cette recherche';
export const SAVE_NAME_LABEL = 'Nom de la recherche';
export const ME_UNKNOWN = 'Votre nom n’est pas encore connu : indiquez-le dans votre profil, puis recommencez.';
export const SAVED_UNREAD = 'Vos recherches enregistrées n’ont pas pu être lues.';

export const SEARCH_TOO_SHORT_MESSAGE = SEARCH_TOO_SHORT;
export const SEARCH_LOADING = 'Recherche en cours…';
export const SEARCH_ERROR = 'La recherche n’a pas pu se faire. Réessayez.';
export const SEARCH_MORE = 'Voir la suite';
export const SEARCH_DRAFT_REFUSAL = 'Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat.';
export const SEARCH_ALSO = 'Vous pouvez aussi chercher dans les archives, les projets clôturés et la corbeille.';
export const SEARCH_PLACEHOLDER_HINT = 'Tapez au moins deux lettres.';
export const SEARCH_ENTER_HINT = 'Entrée ouvre la première réponse.';

export const STATE_LABEL: Record<Exclude<SearchState, null>, string> = { archived: 'Archivée', trash: 'Dans la corbeille' };
/** Une salle ou un matériel ne s'archive pas : il se retire de sa liste. */
export const RETIRED_LABEL = 'Retiré de la liste';
export const PROJECT_STATE_LABEL: Record<SearchProjectState, string> = { closed: 'Projet clôturé', archived: 'Projet archivé' };

/**
 * « Documents » (mandat D-288, X-S) : versions des documents, ajoutées en fin ; jamais proposées dans un espace d'équipe.
 * « Pièces jointes » (audit FUN-09, D-322) : pièces des cartes et des réunions, ajoutées en fin.
 * « Fournisseurs », « Salles et matériel », « Déroulés » (D-830), « Réservations », « Formulaires », « Vos rappels » et « Modèles de projet » (D-1380), « Sondages » (D-1499) :
 * après les réunions, avant ce qui se trouve dans un texte.
 */
/** D-422 (UX-N14) : la famille « card » s'appelle « Éléments » (actions, marchés, décisions… et cartes du tableau). */
export const KIND_LABEL: Record<SearchKind, string> = { project: 'Projets', card: 'Éléments', meeting: 'Réunions', comment: 'Commentaires', case: 'Cases à cocher', document: 'Documents', file: 'Pièces jointes', supplier: 'Fournisseurs', thing: 'Salles et matériel', runsheet: 'Déroulés', spoken: 'Dit en réunion', booking: 'Réservations', form: 'Formulaires', reminder: 'Vos rappels', model: 'Modèles de projet', survey: 'Sondages' };
/** Ordre des familles à l'écran. */
export const KIND_ORDER: readonly SearchKind[] = ['project', 'card', 'meeting', 'spoken', 'supplier', 'thing', 'booking', 'runsheet', 'form', 'survey', 'reminder', 'model', 'comment', 'case', 'document', 'file'];

export const SORT_LABEL: Record<SearchSort, string> = {
  relevance: 'Les plus utiles d’abord',
  recent: 'Les plus récents',
  project: 'Par projet',
  title: 'Par titre',
  due: 'Par échéance',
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
  const base = query.trim() === '' ? 'Aucun élément ne répond à ces critères.' : `Aucun résultat pour « ${query.trim()} ».`;
  return !includeArchived || !includeTrash ? `${base} ${SEARCH_ALSO}` : base;
}
