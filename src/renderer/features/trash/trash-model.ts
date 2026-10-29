/**
 * Corbeille (A4, UC-37, UC-16) : fonctions pures de l'onglet « Éléments supprimés ». Aucune suppression définitive :
 * l'écran ne fait que lister et restaurer (`items.restore`).
 */
import type { Item, Project } from '../../../core/contracts/entities';
import { plural } from '../../components/text';

/** Ce que l'écran liste : seulement les éléments supprimés depuis leur fiche. */
export const TRASH_SCOPE_NOTE = 'Seuls les éléments supprimés depuis leur fiche se retrouvent ici.';

export type TrashScope = 'project' | 'all';

export interface TrashGroup {
  project: Project;
  items: Item[];
}

const byRef = (a: Item, b: Item) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

/** Éléments supprimés, le plus récemment supprimé d'abord (`updatedAt` ne bouge plus après la suppression), puis référence. */
export function trashedItems(items: readonly Item[]): Item[] {
  return items
    .filter((i) => i.deletedAt)
    .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '') || byRef(a, b));
}

/** Regroupe par projet pour « Tous les projets » : projets sans élément supprimé omis, copies partielles ignorées. */
export function groupTrash(entries: readonly { project: Project; items: readonly Item[] }[]): TrashGroup[] {
  return entries
    .filter((e) => !e.project.copy)
    .map((e) => ({ project: e.project, items: trashedItems(e.items.filter((i) => !i.copy)) }))
    .filter((g) => g.items.length > 0);
}

// Réexportés du composant partagé (A5, Demande 7) : la fiche d'un élément supprimé s'en sert aussi.
export { NO_RESTORE_RIGHT, restoreBlockedReason, restoreMessage } from '../../components/restore-item';

export function trashSummary(count: number): string {
  return plural(count, 'élément supprimé', 'éléments supprimés', 'Aucun élément supprimé');
}

export function trashEmptyText(scope: TrashScope): string {
  return scope === 'project' ? 'Aucun élément supprimé dans ce projet.' : 'Aucun élément supprimé dans vos projets.';
}
