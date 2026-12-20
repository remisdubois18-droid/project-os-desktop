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
import { STATUS_FOLLOW_ENTRY } from './kanban-status-messages';
import { PRINT_ENTRY } from './kanban-print-messages';
import { LABELS_BUTTON, LABELS_BUTTON_EDIT } from './kanban-labels-messages';
import type { BoardMenuKey, ColumnMenuKey } from '../../../../core/domain/board-menu';

// ---- Menu du tableau
// Audit du 18/12/2026 (MOT-13) : « Menu » ne disait pas ce que le bouton contient ; « Actions du tableau » le dit.
export const BOARD_MENU_BUTTON = 'Actions du tableau ▾';
export const BOARD_MENU_NAME = 'Actions du tableau';

export const BOARD_ENTRY: Record<BoardMenuKey, string> = {
  columns: 'Colonnes…',
  statusFollow: STATUS_FOLLOW_ENTRY,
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
};

// ---- Menu de la colonne
export const COLUMN_MENU_BUTTON = 'Actions ▾';
/** Le nom lu commence par le texte visible (WCAG 2.5.3) ; la colonne est citée en entier si possible, coupée par `cutColumnName` sinon. */
export const columnMenuName = (column: string): string => `Actions de la colonne « ${cutColumnName(column)} »`;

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

// ---- Historique du projet (onglet « Historique ») : « Commentaires uniquement » et « Afficher plus » (TL2, lecture seulement)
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

// ---- Menu d'une carte (C6, audit du 18/12/2026) : un seul petit bouton à la place de « Étiquettes » et « Archiver » sur chaque carte
export const CARD_MENU_BUTTON = '⋯';
/** Nom lu du bouton : la référence et le titre de la carte, pour distinguer les menus des cartes voisines. */
export const cardMenuName = (ref: string, title: string): string => `Autres choix pour la carte ${ref} — ${title}`;
export const cardLabelsEntry = (hasLabels: boolean): string => `${hasLabels ? LABELS_BUTTON_EDIT : LABELS_BUTTON}…`;
export const CARD_ARCHIVE_ENTRY = 'Archiver la carte';
export const CARD_ARCHIVE_BUSY = 'Archivage en cours.';
