/**
 * Textes de « Créer à partir d'un modèle ou d'un tableau… » de la page des projets (T9b, UC-04, UC-05 en partie) : « Mes modèles » (les vôtres),
 * « Archivés » (repliés, restaurables), les trois modèles fournis (neutres, sans règle de méthode) et le choix d'un tableau à copier. Un modèle ne se
 * supprime jamais : il s'archive et se restaure.
 */
import { MODEL_CARDS_MAX } from '../../../core/domain/board-model';
import { BOARD_COPY_NAME_REQUIRED } from './views/kanban-board-copy-messages';

export const FROM_MODEL_ENTRY = 'Créer à partir d’un modèle ou d’un tableau…';
export const FROM_MODEL_TITLE = 'Créer un tableau à partir d’un modèle ou d’un tableau';
export const FROM_MODEL_NAME = 'Nom du nouveau tableau';
export const FROM_MODEL_CHOOSE = 'Choisir le point de départ';
export const FROM_MODEL_MINE = 'Mes modèles';
export const FROM_MODEL_NONE = 'Vous n’avez encore gardé aucun modèle. Ouvrez un tableau, puis « Garder comme modèle de tableau… » dans son menu.';
export const FROM_MODEL_PROVIDED = 'Modèles fournis';
export const FROM_MODEL_PROVIDED_HELP = 'Trois mises en page simples, sans règle ni méthode. On ne les modifie pas : créez un tableau, ou gardez-les comme les vôtres.';
export const FROM_MODEL_KEEP = 'Garder comme mon modèle';
export const FROM_MODEL_KEPT = 'gardé dans vos modèles';
export const FROM_MODEL_ARCHIVED = 'Archivés';
export const FROM_MODEL_NO_ARCHIVED = 'Aucun modèle archivé.';
export const FROM_MODEL_ARCHIVE = 'Archiver';
export const FROM_MODEL_RESTORE = 'Restaurer';
export const FROM_MODEL_BOARDS = 'Copier un tableau existant';
export const FROM_MODEL_BOARD_FIELD = 'Tableau à copier';
export const FROM_MODEL_BOARD_NONE = 'Aucun tableau à copier.';
export const FROM_MODEL_BOARD_UNREADABLE = 'Vous ne lisez pas tout ce tableau : vous ne pouvez pas le copier.';
export const FROM_MODEL_SUBMIT = 'Créer le tableau';
export const FROM_MODEL_CANCEL = 'Annuler';
export const FROM_MODEL_CLOSE = 'Fermer';
export const FROM_MODEL_PICK = 'Choisissez un modèle ou un tableau.';
export const FROM_MODEL_NAME_REQUIRED = BOARD_COPY_NAME_REQUIRED;
export const FROM_MODEL_NO_ACCOUNT = 'Choisissez votre compte pour garder des modèles de tableau.';
export const FROM_MODEL_STAYS_HERE = 'Vos modèles restent sur cet ordinateur. Ils sont dans la sauvegarde de l’espace, et ils disparaissent si cet ordinateur rejoint une équipe.';
export const FROM_MODEL_CARDS_HELP = `Un modèle peut garder jusqu’à ${MODEL_CARDS_MAX} cartes d’exemple.`;
export const fromModelCounts = (c: { columns: number; labels: number; templates: number; cards: number }): string => {
  const p = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  const parts = [p(c.columns, 'colonne', 'colonnes')];
  if (c.labels > 0) parts.push(p(c.labels, 'étiquette', 'étiquettes'));
  if (c.templates > 0) parts.push(p(c.templates, 'modèle de carte', 'modèles de carte'));
  if (c.cards > 0) parts.push(p(c.cards, 'carte d’exemple', 'cartes d’exemple'));
  return parts.join(', ');
};
export const FROM_MODEL_UNREADABLE = 'Ce modèle est illisible : archivez-le.';
