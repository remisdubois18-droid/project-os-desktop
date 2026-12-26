/**
 * Textes du repli des colonnes du tableau Kanban (T6a, UC-16) : une seule source. Replier est un état d'écran : rien n'est écrit, rien
 * ne change dans les nombres ni dans le projet (D-66, D-69). Un nom de colonne cité est coupé par `cutColumnName` (idempotent).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { limitHeader } from '../../../../core/domain/board-limits';
import { plural } from '../../../components/text';

export const FOLD_ENTRY = 'Replier la colonne';
export const FOLD_ALL_ENTRY = 'Tout replier sauf la première';
export const UNFOLD_ALL_ENTRY = 'Tout déplier';

/** Aide, dite à côté du tableau tant qu'une colonne est repliée. */
export const FOLD_HELP = 'Replier ne change rien aux nombres ni au projet.';
/** Un repli n'est pas un filtre : les cartes d'une colonne repliée existent, elles ne sont seulement pas dessinées. */
export const FOLD_NOT_FILTER = 'Les cartes d’une colonne repliée ne sont pas masquées par le filtre : elles sont seulement repliées.';

/** Nom accessible de la bande : ce qu'elle montre d'abord (nom, nombre), pour que la commande vocale la trouve, puis son geste. */
export const unfoldName = (column: string, cards: number): string => `${cutColumnName(column)} ${plural(cards, 'carte', 'cartes')} : déplier la colonne`;
/** État de la limite écrit en mots sur la bande (jamais la couleur seule) ; `null` : pas de limite. */
export const foldedLimitWords = (counted: number, limit: number | null, done: number): string | null => (limit === null ? null : limitHeader(counted, limit, done));

export const columnFolded = (column: string): string => `Colonne « ${cutColumnName(column)} » repliée.`;
export const columnUnfolded = (column: string): string => `Colonne « ${cutColumnName(column)} » dépliée.`;
export const ALL_FOLDED = 'Toutes les colonnes sont repliées, sauf la première.';
export const ALL_UNFOLDED = 'Toutes les colonnes sont dépliées.';
/** Alt + flèches d'une carte : les colonnes repliées sont sautées. */
export const FOLD_SKIPPED = 'Les colonnes repliées sont sautées.';
/** Raison dite quand on ne peut pas replier la dernière colonne dépliée. */
export const FOLD_LAST = 'Gardez au moins une colonne dépliée.';
