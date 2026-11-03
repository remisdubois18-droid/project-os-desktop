/**
 * Textes de « Garder comme modèle de tableau » et de « Mes modèles » (T9b, UC-04, UC-05). Les phrases sur le sort d'un modèle sont **écrites d'après
 * les essais** (`t9-modeles-fichier` : sauvegarde, restauration, jonction à une équipe). Un modèle ne se supprime jamais : il s'archive.
 */
import { MODEL_CARDS_MAX, MODEL_NAME_MAX } from '../../../../core/domain/board-model';

export const MODEL_ENTRY = 'Garder comme modèle de tableau…';
export const MODEL_TITLE = 'Garder comme modèle de tableau';
export const MODEL_NAME_FIELD = 'Nom du modèle';
export const MODEL_CHOICE = 'Que garder ?';
export const MODEL_STRUCTURE = 'Seulement la structure';
export const MODEL_WITH_CARDS = `Avec jusqu’à ${MODEL_CARDS_MAX} cartes d’exemple`;
export const MODEL_SUBMIT = 'Garder le modèle';
export const MODEL_CANCEL = 'Annuler';
export const MODEL_CLOSE = 'Fermer';
export const MODEL_NAME_REQUIRED = 'Donnez un nom au modèle.';
export const MODEL_NAME_TOO_LONG = `Ce nom est trop long : ${MODEL_NAME_MAX} signes au plus.`;
/** Vrai d'après `t9-modeles-fichier` : le modèle est dans la sauvegarde de l'espace, jamais dans le fichier d'un projet, et disparaît quand ce poste rejoint une équipe. */
export const MODEL_STAYS_HERE = 'Ce modèle reste sur cet ordinateur : il ne part pas avec le fichier du projet. Il est dans la sauvegarde de l’espace, et il disparaît si cet ordinateur rejoint une équipe.';
export const MODEL_SIZE_PROMISE = 'Un modèle garde les colonnes et leurs limites, les étiquettes et les modèles de carte. Il ne garde ni droit, ni commentaire, ni pièce jointe.';
export const MODEL_TOO_MANY_CARDS = (n: number): string => `Ce tableau compte ${n} cartes : un modèle garde ${MODEL_CARDS_MAX} cartes d’exemple au plus. Gardez seulement la structure.`;
export const MODEL_SAVED = (name: string): string => `Le modèle « ${name} » est gardé.`;
export const MODEL_NO_ACCOUNT = 'Choisissez votre compte pour garder des modèles de tableau.';
export const MODEL_NO_RIGHT = 'Vous ne pouvez pas garder de modèle de tableau.';
