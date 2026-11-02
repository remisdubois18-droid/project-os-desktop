/**
 * Textes de « Copier la colonne » (T6c, UC-16, UC-37) : une seule source, en français clair. « Seulement la colonne » est proposé d'abord ;
 * « La colonne avec ses cartes » suit **exactement** les règles de la copie d'une carte décidées par T5 (jamais une règle à part : contenu copié,
 * bornes, une par une, pas d'« Annuler »). Un nom de colonne cité est coupé par `cutColumnName` (idempotent).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { COPY_MAX_CARDS } from '../../../../core/domain/board-selection';
import { COPY_HELP } from './kanban-card-copy-messages';

export const COPY_ENTRY = 'Copier la colonne…';
export const copyTitle = (column: string): string => `Copier la colonne « ${cutColumnName(column)} »`;
export const COPY_NAME_FIELD = 'Nom de la nouvelle colonne';
export const COPY_CHOICE = 'Que copier ?';
export const COPY_ONLY = 'Seulement la colonne';
export const COPY_WITH = 'La colonne avec ses cartes';
export const COPY_SUBMIT = 'Copier';
export const COPY_CANCEL = 'Annuler';

export const COPY_PLACE = 'La copie se place juste à droite de la colonne.';
export const COPY_LIMIT_KEPT = 'La limite de cartes de la colonne est copiée.';
export const COPY_ARCHIVED_STAY = 'Les cartes archivées ne sont pas copiées.';
export const COPY_FILTER_IGNORED = 'Le filtre est ignoré : toutes les cartes de la colonne sont copiées.';
/** Dite seulement quand « avec ses cartes » est choisi : ce que T5 décide pour la copie d'une carte, ni plus ni moins. */
export const COPY_CARDS_HELP = `Les cartes sont copiées une par une, dans l’ordre de la colonne, comme avec « Copier la carte » (au plus ${COPY_MAX_CARDS} cartes). Si une copie échoue, les cartes déjà copiées restent. Cette copie ne s’annule pas d’un geste. ${COPY_HELP}`;
export const COPY_NO_CREATE = 'Vous ne pouvez pas créer de cartes.';

export const columnCopied = (source: string, copy: string): string => `Colonne « ${cutColumnName(source)} » copiée : « ${cutColumnName(copy)} ».`;
export const columnCopyFailed = (reason: string): string => `La colonne n’a pas été copiée : ${reason}`;
/** La colonne est copiée mais ses cartes ne l'ont pas toutes été (la phrase de T5 suit, `copyStopped`). */
export const COPY_PARTIAL = 'La colonne est copiée, mais la copie des cartes est incomplète.';
