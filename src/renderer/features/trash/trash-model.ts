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

/** Raison pour laquelle restaurer est impossible dans ce projet, sinon `null`. */
export function restoreBlockedReason(project: Pick<Project, 'status'>): string | null {
  if (project.status === 'closed') return 'Ce projet est clôturé : rouvrez-le pour restaurer cet élément.';
  if (project.status === 'archived') return 'Ce projet est archivé : désarchivez-le pour restaurer cet élément.';
  return null;
}

export const NO_RESTORE_RIGHT = 'Votre compte ne peut pas restaurer d’élément dans ce projet.';

export function trashSummary(count: number): string {
  return plural(count, 'élément supprimé', 'éléments supprimés', 'Aucun élément supprimé');
}

export function trashEmptyText(scope: TrashScope): string {
  return scope === 'project' ? 'Aucun élément supprimé dans ce projet.' : 'Aucun élément supprimé dans vos projets.';
}

/** Message de succès : nomme l'élément et dit où il est revenu. */
export function restoreMessage(item: Pick<Item, 'ref' | 'title'>, project: Pick<Project, 'name'> | null = null): string {
  return `${item.ref} « ${item.title} » est revenu dans ${project ? `le projet « ${project.name} »` : 'ce projet'}.`;
}
