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
