/**
 * Phrases des menus du tableau et de la colonne (TL2, UC-16, UC-37) : une seule source. Mots simples ; pluriels par `plural` ;
 * un nom de colonne cité en entier ou coupé par `cutColumnName` (idempotent), jamais tronqué à la main.
 */
import { cutColumnName } from '../../../../core/domain/board';
import { plural } from '../../../components/text';
import { ARCHIVE_ALL_ENTRY, ARCHIVE_COLUMN_ENTRY, ARCHIVE_ENTRY, INTAKE_ENTRY, MOVE_ALL_ENTRY } from './kanban-archive-messages';
import { INSERT_LEFT_ENTRY, INSERT_RIGHT_ENTRY, MOVE_LEFT_ENTRY, MOVE_RIGHT_ENTRY } from './kanban-arrange-messages';
import { FOLD_ALL_ENTRY, FOLD_ENTRY, UNFOLD_ALL_ENTRY } from './kanban-fold-messages';
import { COPY_ENTRY } from './kanban-copy-messages';
import { LIMIT_BUTTON } from './kanban-limit-messages';
import { SORT_ENTRY } from './kanban-sort-messages';
import { SELECT_BOARD_ENTRY, SELECT_COLUMN_ENTRY } from './kanban-select-messages';
import { FROM_TEMPLATE_ENTRY, TEMPLATES_ENTRY } from './kanban-template-messages';
import { AUTOMATIONS_ENTRY } from './automation-messages';
import { RULES_ENTRY } from './kanban-rules-messages';
import { BOARD_COPY_ENTRY } from './kanban-board-copy-messages';
import { MODEL_ENTRY } from './board-models-messages';
import { PRINT_ENTRY } from './kanban-print-messages';
import { EXPORT_ENTRY } from '../../../components/export-project-messages';
import type { BoardMenuKey, ColumnMenuKey } from '../../../../core/domain/board-menu';

// ---- Menu du tableau
export const BOARD_MENU_BUTTON = 'Menu du tableau ▾';
export const BOARD_MENU_NAME = 'Menu du tableau';

export const BOARD_ENTRY: Record<BoardMenuKey, string> = {
  columns: 'Colonnes…',
  foldAll: FOLD_ALL_ENTRY,
  unfoldAll: UNFOLD_ALL_ENTRY,
  labels: 'Étiquettes…',
  select: SELECT_BOARD_ENTRY,
  templates: TEMPLATES_ENTRY,
  automations: AUTOMATIONS_ENTRY,
  rules: RULES_ENTRY,
  archive: ARCHIVE_ENTRY,
  copyBoard: BOARD_COPY_ENTRY,
  saveModel: MODEL_ENTRY,
  print: PRINT_ENTRY,
  exportProject: EXPORT_ENTRY,
  history: 'Historique du projet',
  close: 'Clôturer le projet…',
  reopen: 'Rouvrir le projet…',
};

export const BOARD_ARCHIVED_NOTE = 'Ce projet est archivé : il ne peut plus être clôturé ni rouvert.';

// ---- Menu de la colonne
export const COLUMN_MENU_BUTTON = 'Menu ▾';
/** Le nom de la colonne est cité en entier si possible ; coupé par `cutColumnName` sinon (idempotent). */
export const columnMenuName = (column: string): string => `Menu de la colonne « ${cutColumnName(column)} »`;

export const COLUMN_ENTRY: Record<ColumnMenuKey, string> = {
  rename: 'Renommer la colonne',
  addTop: 'Ajouter une carte en haut',
  fromTemplate: FROM_TEMPLATE_ENTRY,
  sort: SORT_ENTRY,
  insertLeft: INSERT_LEFT_ENTRY,
  insertRight: INSERT_RIGHT_ENTRY,
  moveLeft: MOVE_LEFT_ENTRY,
  moveRight: MOVE_RIGHT_ENTRY,
  fold: FOLD_ENTRY,
  copy: COPY_ENTRY,
  limit: LIMIT_BUTTON,
  selectAll: SELECT_COLUMN_ENTRY,
  moveAll: MOVE_ALL_ENTRY,
  archiveCards: ARCHIVE_ALL_ENTRY,
  intake: INTAKE_ENTRY,
  archive: ARCHIVE_COLUMN_ENTRY,
};

// ---- Renommer sur place
export const renameButtonName = (column: string): string => `Renommer la colonne « ${cutColumnName(column)} »`;
export const RENAME_FIELD = 'Nom de la colonne';
export const RENAME_HINT = 'Entrée enregistre, Échap annule.';
export const renameSaved = (label: string): string => `La colonne s’appelle maintenant « ${label} ».`;
export const RENAME_GONE = 'Cette colonne n’existe plus : elle a été retirée entre-temps.';

// ---- Ajouter une carte en haut
/** La carte est créée, mais la seconde écriture (la mettre en tête) a échoué : elle reste en bas de sa colonne. */
export const addedNotOnTop = (ref: string, target: string): string => `${ref} a été ajoutée, mais elle n’a pas pu être mise en haut de « ${cutColumnName(target)} » : elle est en bas.`;
/** La carte a été retirée entre la création et la mise en tête (un autre poste). */
export const addedGone = (ref: string): string => `${ref} a été ajoutée, puis retirée avant d’être mise en haut : elle n’existe plus.`;

// ---- Clôturer le projet depuis le menu du tableau (mêmes fenêtres que la fiche du projet)
export const CLOSE_TITLE = 'Clôturer le projet';
export const CLOSE_SEE_CHECKS = 'Voir les contrôles';
export const CLOSE_DISMISS = 'Fermer';
/** Le compte peut clôturer mais ne lit pas les contrôles de clôture : la fenêtre ne devine rien. */
export const CLOSE_CHECKS_UNREADABLE = 'Les contrôles de clôture ne peuvent pas être lus avec votre compte : ouvrez la fiche du projet.';

// ---- Historique du projet : « Commentaires uniquement » et « Afficher plus » (TL2, lecture seulement)
export const HISTORY_COMMENTS_ONLY = 'Commentaires uniquement';
export const HISTORY_MORE = 'Afficher plus';
/** Compte qui ne lit pas tout le projet : le filtre ne porte que sur ce qui est déjà affiché ; on n'affirme jamais qu'il n'y a rien de plus ancien. */
export const HISTORY_LOCAL_NOTE = 'Seuls les événements déjà affichés sont filtrés.';
/** Fin exacte, dite seulement pour un compte qui lit tout le projet. */
export const HISTORY_END = 'Aucun événement plus ancien.';
export const HISTORY_NO_COMMENT = 'Aucun commentaire dans ce projet.';
export const HISTORY_NO_COMMENT_LOCAL = 'Aucun commentaire parmi les événements affichés.';
export const eventsAdded = (n: number): string => `${plural(n, 'événement ajouté', 'événements ajoutés')}.`;
export const eventsShown = (n: number): string => `${plural(n, 'événement affiché', 'événements affichés')}.`;
/** Compte qui ne lit pas l'historique du projet : rien n'est demandé, rien n'est inscrit au Journal. */
export const HISTORY_UNREADABLE = 'Votre compte ne lit pas l’historique de ce projet.';
