/**
 * Phrases des menus du tableau et de la colonne (TL2, UC-16, UC-37) : une seule source. Mots simples ; pluriels par `plural` ;
 * un nom de colonne cité en entier ou coupé par `cutColumnName` (idempotent), jamais tronqué à la main.
 */
import { cutColumnName } from '../../../../core/domain/board';
import type { BoardMenuKey, ColumnMenuKey } from '../../../../core/domain/board-menu';

// ---- Menu du tableau
export const BOARD_MENU_BUTTON = 'Menu du tableau ▾';
export const BOARD_MENU_NAME = 'Menu du tableau';

export const BOARD_ENTRY: Record<BoardMenuKey, string> = {
  labels: 'Étiquettes…',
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
};

// ---- Renommer sur place
export const renameButtonName = (column: string): string => `Renommer la colonne « ${cutColumnName(column)} »`;
export const RENAME_FIELD = 'Nom de la colonne';
export const RENAME_HINT = 'Entrée enregistre, Échap annule.';
export const renameSaved = (label: string): string => `La colonne s’appelle maintenant « ${label} ».`;
export const RENAME_GONE = 'Cette colonne n’existe plus : un autre poste l’a retirée.';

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
