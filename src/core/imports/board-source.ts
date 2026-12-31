/**
 * Reprise d'un tableau entier (D-1530) : forme commune à l'export JSON de Trello et au classeur Excel de Planner. Fonctions pures. Rien
 * n'est deviné ici : ce qu'un fichier ne dit pas reste vide, et ce qui ne peut pas être lu est écrit dans `warnings`.
 */
import type { LabelColorKey } from '../domain/labels';
import { cutText, receivedTitle, stripInvisibleChars } from '../domain/text';

/** Cartes lues au plus dans un fichier, archivées comprises. */
export const BOARD_IMPORT_MAX_CARDS = 5_000;
/** Cartes reprises au plus en une fois : au-delà, l'aperçu et l'écriture seraient trop longs. */
export const BOARD_IMPORT_MAX_TAKEN = 2_000;

export type BoardTool = 'trello' | 'planner';
/** `source` : origine gardée par chaque élément repris (`Provenance.externalSource`) ; celle de Planner est aussi celle du compte Microsoft 365. */
export const BOARD_TOOLS: Record<BoardTool, { source: string; tool: string; label: string }> = {
  trello: { source: 'trello', tool: 'Trello', label: 'Trello' },
  planner: { source: 'microsoft-planner', tool: 'Microsoft Planner', label: 'Planner' },
};

export interface SourceEntry {
  text: string;
  done: boolean;
  assignee: string | null;
  due: string | null;
}
export interface SourceChecklist {
  title: string;
  entries: SourceEntry[];
}
export interface SourceComment {
  author: string;
  /** Instant du commentaire (ISO), `null` s'il est illisible. */
  at: string | null;
  text: string;
}
export interface SourceCard {
  /** Identifiant dans l'outil ; `null` : le fichier n'en donne pas. */
  key: string | null;
  /** Ligne du classeur, ou rang de la carte dans l'export (à partir de 1). */
  line: number;
  title: string;
  description: string;
  /** Clé de sa colonne. */
  column: string;
  /** Clé de ce qui donne son statut : sa colonne (Trello), son avancement (Planner). */
  progress: string;
  /** Marquée terminée dans l'outil. */
  done: boolean;
  archived: boolean;
  /** Clés des étiquettes. */
  labels: string[];
  people: string[];
  start: string | null;
  due: string | null;
  priority: string | null;
  checklists: SourceChecklist[];
  comments: SourceComment[];
  /** Commentaires que l'outil annonce sans les avoir mis dans le fichier. */
  missingComments: number;
  /** Ce qui n'a pas de place dans une fiche : écrit en une phrase chacune dans un commentaire de l'élément. */
  extras: string[];
}
export interface SourceBoard {
  tool: BoardTool;
  /** Identifiant du tableau dans l'outil ; `null` : le fichier n'en donne pas. */
  id: string | null;
  name: string;
  columns: { key: string; name: string; archived: boolean }[];
  /** Ce qui donne un statut, dans l'ordre (`SourceCard.progress`). */
  progress: { key: string; name: string }[];
  labels: { key: string; name: string; color: LabelColorKey }[];
  cards: SourceCard[];
  warnings: string[];
  /** Planner : ordre des dates écrites en texte ; `null` sans date à lire. */
  dateOrder: { order: DateOrder; certain: boolean; example: string } | null;
}

export type DateOrder = 'dmy' | 'mdy';

/** Texte sur plusieurs lignes, sans signe invisible. */
export const boardText = (v: unknown): string => (typeof v === 'string' ? stripInvisibleChars(v.replace(/\r\n?/g, '\n'), { tab: true, lineBreaks: true }).trim() : '');
export const boardLine = (v: unknown): string => (typeof v === 'string' ? receivedTitle(v) : '');
/** Nom d'une personne, dans la borne d'une fiche. */
export const boardPerson = (v: unknown): string => cutText(boardLine(v), 200);
