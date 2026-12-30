/**
 * Phrases de la page « Projets » pour les favoris, les récents et la recherche d'un projet (T9a). Une seule source :
 * l'écran et les essais de textes (`tests/unit-web/t9-marques-textes.test.ts`) lisent ces constantes. Mots simples ;
 * « favori » et « récents » ne désignent que des raccourcis de la personne, jamais un état du projet.
 */
import { SEARCH_MAX_CHARS, FAVORITES_MAX, RECENT_MAX } from '../../../core/domain/project-marks';
import { plural } from '../../components/text';

export const FAVORITES_TITLE = 'Favoris';
export const RECENT_TITLE = 'Récents';
export const LIST_TITLE = 'Liste des projets';
export const CLEAR_RECENT = 'Vider les récents';
/** Nom lu : commence par le texte du bouton (D-336, WCAG 2.5.3). */
export const CLEAR_RECENT_LABEL = 'Vider les récents (liste des projets récents)';

/** Phrase sous les blocs : à qui sont les raccourcis, et ce qu'ils ne changent pas. */
export const MARKS_NOTE = 'Vos favoris et vos récents ne sont vus que par vous. Ils ne changent rien aux projets.';
export const FAVORITES_HINT = `Au plus ${FAVORITES_MAX} favoris.`;
export const RECENT_HINT = `Les ${RECENT_MAX} derniers projets que vous avez ouverts.`;

export const FAVORITES_FULL = `Vous avez déjà ${FAVORITES_MAX} favoris : retirez-en un avant d’en ajouter un autre.`;
export const FAVORITE_FAILED = 'Le favori n’a pas pu être enregistré. Réessayez.';

export const ADD_FAVORITE = 'Mettre en favori';
export const REMOVE_FAVORITE = 'Retirer des favoris';

/** Nom accessible entier de l'étoile (jamais la couleur ni une icône seule). */
export const favoriteLabel = (projectName: string, pressed: boolean): string =>
  pressed ? `${REMOVE_FAVORITE} : ${projectName}` : `${ADD_FAVORITE} : ${projectName}`;

export const favoriteAnnounced = (projectName: string, added: boolean): string =>
  added ? `« ${projectName} » est dans vos favoris.` : `« ${projectName} » n’est plus dans vos favoris.`;

export const RECENT_CLEARED = 'La liste des récents est vide.';

export const SEARCH_LABEL = 'Rechercher un projet';
export const SEARCH_HINT = 'Cherche dans le nom et dans le code du projet.';
export const SEARCH_NONE = 'Aucun projet trouvé.';
export const searchFound = (n: number): string => plural(n, 'projet trouvé', 'projets trouvés', SEARCH_NONE);
export const searchMaxLength = SEARCH_MAX_CHARS;

/** Nom d’un projet pour la phrase annoncée : coupé de façon idempotente. */
export function cutName(name: string, max = 80): string {
  const chars = Array.from(name);
  return chars.length <= max ? name : `${chars.slice(0, max - 1).join('')}…`;
}
