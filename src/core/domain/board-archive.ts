/**
 * Règle pure de l'archive d'une carte du tableau Kanban (T4a, UC-16, UC-37, UC-42). Aucun accès à la base ni à l'écran : une seule
 * définition de « carte archivée » pour le tableau, les trois autres vues et les rappels du tableau. D-66 : archiver ne retire
 * rien du projet ; seul le tableau et les vues qui le suivent masquent la carte.
 */
import { compareFreeColumns, type FreeColumn } from './board';
import { UUID_PATTERN } from './ids';
import { rankBetween } from './rank';

/** Nombre maximal de cartes d'une même opération d'archive (même plafond que `board.removeColumn`). */
export const ARCHIVE_MAX_CARDS = 500;

/** Une carte archivée : sa ligne dans `board_archived_cards` (aucun titre : l'écran joint avec `items.list`). */
export interface ArchivedCard {
  itemId: string;
  archivedAt: string;
  archivedBy: string;
}

/** Identifiants des cartes archivées. */
export function hiddenCardIds(archive: readonly Pick<ArchivedCard, 'itemId'>[]): Set<string> {
  return new Set(archive.map((a) => a.itemId));
}

/** Les éléments qui ne sont pas archivés (ordre conservé). */
export function withoutArchived<T extends { id: string }>(items: readonly T[], hidden: ReadonlySet<string>): T[] {
  return hidden.size === 0 ? [...items] : items.filter((i) => !hidden.has(i.id));
}

export const ARCHIVE_EMPTY_MESSAGE = 'Aucune carte à archiver.';
export const RESTORE_EMPTY_MESSAGE = 'Aucune carte à restaurer.';
export const ARCHIVE_TOO_MANY_MESSAGE = `On n’archive pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`;
export const ARCHIVE_DUPLICATE_MESSAGE = 'Une carte figure deux fois dans la liste.';
export const ARCHIVE_BAD_ID_MESSAGE = 'Une carte de la liste n’est pas reconnue.';

/** Liste de cartes d'une opération d'archive : 1 à 500, sans doublon, de la forme d'un identifiant de l'application. `null` : valide. */
export function validateArchiveCards(ids: readonly string[], empty: string = ARCHIVE_EMPTY_MESSAGE): string | null {
  if (ids.length === 0) return empty;
  if (ids.length > ARCHIVE_MAX_CARDS) return ARCHIVE_TOO_MANY_MESSAGE;
  if (ids.some((id) => typeof id !== 'string' || !UUID_PATTERN.test(id))) return ARCHIVE_BAD_ID_MESSAGE;
  if (new Set(ids).size !== ids.length) return ARCHIVE_DUPLICATE_MESSAGE;
  return null;
}

/**
 * Colonne d'arrivée d'une carte restaurée (P5). `placedIn` : colonne de son rangement (`null` : aucun) ; `columns` : les colonnes
 * du tableau. Une carte dont le rangement existe est restaurée **à sa place** (`columnId: null` : rien à écrire, son rang et son
 * rangement n'ont jamais bougé). Une carte rangée dans une colonne disparue est ramenée dans la première colonne, et l'écran le dit
 * (`fellBack`). Sans rangement : elle est déjà dans la première colonne, rien n'est écrit. Sans colonne : rien à écrire.
 */
export function restoreTarget(
  placedIn: string | null,
  columns: readonly { id: string; label: string }[],
): { columnId: string | null; fellBack: boolean; label: string | null } {
  if (placedIn === null || columns.length === 0) return { columnId: null, fellBack: false, label: columns[0]?.label ?? null };
  if (columns.some((c) => c.id === placedIn)) return { columnId: null, fellBack: false, label: columns.find((c) => c.id === placedIn)!.label };
  return { columnId: columns[0]!.id, fellBack: true, label: columns[0]!.label };
}

/** Résumé du Journal d'un archivage : la référence seulement, jamais un titre ni un nombre de cartes. */
export const cardArchivedSummary = (ref: string): string => `${ref} archivée du tableau`;
export const cardRestoredSummary = (ref: string): string => `${ref} restaurée sur le tableau`;

/* ------------------------------------------------------------------------------------------------ Colonnes (T4b) */

/** Une colonne archivée : sa ligne dans `board_archived_columns` et les cartes masquées avec elle (calculées à la lecture, jamais stockées). */
export interface ArchivedColumn {
  columnId: string;
  archivedAt: string;
  archivedBy: string;
  cardIds: readonly string[];
}

/** Identifiants des cartes masquées : archivées une à une, ou masquées avec leur colonne archivée. Une seule définition pour toutes les vues. */
export function hiddenIds(cards: readonly Pick<ArchivedCard, 'itemId'>[], columns: readonly Pick<ArchivedColumn, 'cardIds'>[]): Set<string> {
  const out = hiddenCardIds(cards);
  for (const c of columns) for (const id of c.cardIds) out.add(id);
  return out;
}

/** Cartes masquées d'un projet, par la règle des tableaux : inscrit par le module `boards`, lu par la recherche. */
export const HIDDEN_CARDS_SERVICE = 'boards.hiddenCards';
export type HiddenCards = (projectId: string) => ReadonlySet<string>;

/** Colonnes non archivées (ordre conservé). */
export function visibleColumns<T extends { id: string }>(columns: readonly T[], archived: ReadonlySet<string>): T[] {
  return archived.size === 0 ? [...columns] : columns.filter((c) => !archived.has(c.id));
}

/**
 * Colonne qui reçoit les cartes nouvelles : la colonne choisie si elle existe et n'est pas archivée ; sinon la première colonne non
 * archivée ; sinon `null` (colonne provisoire). Sans réglage, c'est la première colonne : comportement d'avant T4.
 */
export function intakeColumnId(columns: readonly FreeColumn[], archived: ReadonlySet<string>, chosen: string | null): string | null {
  const visible = visibleColumns(columns, archived);
  if (chosen !== null && visible.some((c) => c.id === chosen)) return chosen;
  return [...visible].sort(compareFreeColumns)[0]?.id ?? null;
}

export const COLUMN_UNKNOWN_MESSAGE = 'Cette colonne n’existe plus : rouvrez le tableau et recommencez.';
export const COLUMN_ARCHIVED_MESSAGE = 'Cette colonne est archivée : restaurez-la d’abord.';
export const COLUMN_INTAKE_MESSAGE = 'Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.';
export const COLUMN_LAST_MESSAGE = 'Gardez au moins une colonne visible.';

/** Raison d'un refus d'archiver la colonne `id`, ou `null`. Refuse la colonne des cartes nouvelles et la dernière colonne visible. */
export function validateArchiveColumn(columns: readonly FreeColumn[], archived: ReadonlySet<string>, chosen: string | null, id: string): string | null {
  if (!columns.some((c) => c.id === id)) return COLUMN_UNKNOWN_MESSAGE;
  const visible = visibleColumns(columns, archived);
  if (visible.length <= 1) return COLUMN_LAST_MESSAGE;
  if (intakeColumnId(columns, archived, chosen) === id) return COLUMN_INTAKE_MESSAGE;
  return null;
}

export const MOVE_ALL_SAME_MESSAGE = 'Choisissez une autre colonne pour y mettre les cartes.';
export const MOVE_ALL_STALE_MESSAGE = 'La liste a changé, rouvrez le tableau.';
export const MOVE_ALL_RANKS_MESSAGE = 'Chaque carte doit recevoir sa place dans la colonne d’arrivée.';

/** Raison d'un refus de déplacer toutes les cartes de `from` vers `to`, ou `null`. Ni la même colonne, ni une colonne archivée. */
export function validateMoveAll(columns: readonly FreeColumn[], archived: ReadonlySet<string>, from: string, to: string): string | null {
  if (!columns.some((c) => c.id === from) || !columns.some((c) => c.id === to)) return COLUMN_UNKNOWN_MESSAGE;
  if (from === to) return MOVE_ALL_SAME_MESSAGE;
  if (archived.has(from) || archived.has(to)) return COLUMN_ARCHIVED_MESSAGE;
  return null;
}

export const columnArchivedSummary = (label: string): string => `Colonne « ${label} » archivée`;
export const columnRestoredSummary = (label: string): string => `Colonne « ${label} » restaurée`;
export const cardMovedSummary = (ref: string, label: string): string => `${ref} déplacée dans « ${label} »`;

/**
 * Places absolues de `count` cartes déplacées à la **fin** d'une colonne, dans l'ordre d'avant : chacune prolonge la précédente
 * (`rankBetween(précédente, aucune)`), la première prolonge le dernier rang de la colonne d'arrivée (`lastRank`, `null` : colonne
 * sans carte à rang). Lève la phrase de dépassement de `rank.ts` si une clé deviendrait trop longue : rien n'est envoyé.
 * Les cartes sans rang de la colonne d'arrivée (lignes anciennes) restent à la suite des cartes à rang.
 */
export function ranksToAppend(lastRank: string | null, count: number): string[] {
  const out: string[] = [];
  let previous = lastRank;
  for (let i = 0; i < count; i++) {
    previous = rankBetween(previous, null);
    out.push(previous);
  }
  return out;
}

export const INTAKE_ARCHIVED_MESSAGE = 'Cette colonne est archivée : choisissez une colonne visible pour recevoir les cartes nouvelles.';
export const INTAKE_TOO_MANY_MESSAGE = `Plus de ${ARCHIVE_MAX_CARDS} cartes n’ont pas de colonne : rangez-en d’abord une partie dans une colonne, puis recommencez.`;
export const INTAKE_ALREADY_MESSAGE = 'Cette colonne reçoit déjà les cartes nouvelles.';
export const INTAKE_HELP = 'Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne.';
export const intakeSetSummary = (label: string): string => `Les cartes nouvelles arrivent maintenant dans « ${label} »`;

/** Raison d'un refus de choisir `id` comme colonne des cartes nouvelles, ou `null`. Colonne du tableau, non archivée. */
export function validateSetIntake(columns: readonly FreeColumn[], archived: ReadonlySet<string>, id: string): string | null {
  if (!columns.some((c) => c.id === id)) return COLUMN_UNKNOWN_MESSAGE;
  if (archived.has(id)) return INTAKE_ARCHIVED_MESSAGE;
  return null;
}
