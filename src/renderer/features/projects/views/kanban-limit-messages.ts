/**
 * Textes de la limite de cartes du tableau Kanban (D2a) : français clair, sans jargon interne (le mot de l'écran est
 * « Limite de cartes » ; « limite de travail en cours » reste dans le guide). Les phrases qui disent l'état d'une colonne, les
 * annonces et la confirmation viennent du noyau (`board-limits.ts`, utilisé aussi par le Journal). Pluriels par `plural`.
 */
import { plural } from '../../../components/text';

export const LIMIT_BUTTON = 'Limite de cartes…';
export const limitButtonName = (column: string): string => `Limite de cartes de la colonne « ${column} »`;
/** Colonne provisoire d'un tableau libre sans colonne : rien à limiter. */
export const LIMIT_CREATE_FIRST = 'Créez d’abord une colonne';

export const limitDialogTitle = (column: string): string => `Limite de cartes de la colonne « ${column} »`;
export const LIMIT_FIELD = 'Nombre maximum de cartes (laissez vide pour ne pas limiter)';
export const LIMIT_NOTE = 'Une limite n’empêche rien : elle vous prévient quand elle est atteinte ou dépassée.';
/** Limite prise dans la fiche du projet (D-1497). */
export const limitFromSheet = (field: string): string => `Cette limite vient de « ${field} », dans la fiche du projet. Un nombre écrit ici la remplace pour cette colonne.`;
export const limitClearInSheet = (field: string): string => `Pour ne plus limiter cette colonne, videz « ${field} » dans la fiche du projet.`;
export const LIMIT_SAVE = 'Enregistrer';
export const LIMIT_REMOVE = 'Retirer la limite';
export const LIMIT_CANCEL = 'Annuler';

/**
 * Ce que la valeur saisie ferait à la colonne telle qu'elle est ; `null` : rien à signaler. `cards` : les cartes comptées ;
 * `notCounted` : les cartes terminées de la colonne, qui ne comptent pas (D3) — la phrase le dit quand il y en a.
 */
export function alreadyContains(cards: number, limit: number, notCounted = 0): string | null {
  const contains = `Cette colonne contient déjà ${plural(cards, 'carte', 'cartes')}${notCounted > 0 ? ' (terminées non comptées)' : ''}`;
  if (cards > limit) return `${contains} : elle sera signalée comme dépassée.`;
  if (cards === limit) return `${contains} : la limite sera signalée comme atteinte.`;
  return null;
}

/** En-tête quand un filtre masque des cartes de la colonne : les deux notions se croisent, chacune garde son mot. */
export const shownAndLimit = (shown: number, limitText: string): string => `${plural(shown, 'affichée', 'affichées')} · ${limitText}`;

/* ------------------------------------------------------------------------------------------------ Confirmation avant d'ajouter */
export const CONFIRM_TITLE = 'Limite de cartes';
export const CONFIRM_PLACE = 'Placer quand même';
export const CONFIRM_CANCEL = 'Annuler';
