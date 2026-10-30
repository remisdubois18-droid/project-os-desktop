/**
 * Règle pure de l'archive d'une carte du tableau Kanban (T4a, UC-16, UC-37, UC-42). Aucun accès à la base ni à l'écran : une seule
 * définition de « carte archivée » pour le tableau, les trois autres vues et les rappels du tableau. D-66 : archiver ne retire
 * rien du projet ; seul le tableau et les vues qui le suivent masquent la carte.
 */
import { UUID_PATTERN } from './ids';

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
