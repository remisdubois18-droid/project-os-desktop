/**
 * Éléments supprimés lus pour ouvrir leur fiche (A5B, UC-37) : seul endroit de l'écran qui lit `items.list` avec
 * `includeDeleted` pour l'Historique du projet et le lien direct (l'onglet « Éléments supprimés » d'A4 garde son chargeur : il
 * lit aussi les autres projets). Aucune méthode, aucun contrat : la lecture est celle d'A4.
 *
 * Règles (choix de forme 2, 3 et 5 de la fiche) :
 * - une copie partielle ne reçoit jamais d'élément supprimé : aucune lecture ;
 * - toute erreur (lecture en échec, identifiant hostile rejeté à la validation) donne `[]`,
 *   jamais une exception ni une bannière : l'appelant garde son texte comme aujourd'hui ;
 * - un résultat dépassé (lecture plus récente, écran quitté) est ignoré (`loadGenerations`).
 */
import type { Item, Project } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { loadGenerations } from '../../api/load-generations';
import { isCopy } from './copy-text';

/** Les éléments supprimés d'une liste. */
export function deletedOnly(items: readonly Item[]): Item[] {
  return items.filter((i) => i.deletedAt);
}

/** Éléments vivants puis supprimés du projet : le vivant gagne toujours, un élément d'un autre projet n'entre jamais. */
export function withDeleted(living: readonly Item[], deleted: readonly Item[], projectId: string): Item[] {
  const known = new Set(living.map((i) => i.id));
  return [...living, ...deleted.filter((i) => i.deletedAt && i.projectId === projectId && !known.has(i.id))];
}

export interface DeletedItemsLoader {
  /** Éléments supprimés du projet (ou seulement ceux de `ids`) ; `[]` sans appel pour une copie. */
  load(project: Pick<Project, 'id'> & { copy?: true | undefined }, ids?: string[]): Promise<Item[]>;
  /** Écran quitté : toute lecture en cours rend `[]`. */
  cancel(): void;
}

/** Un chargeur par écran appelant (chacun a ses propres générations : l'Historique et le lien direct ne se dépassent pas). */
export function createDeletedItemsLoader(): DeletedItemsLoader {
  const generations = loadGenerations();
  return {
    cancel: () => generations.cancel(),
    async load(project, ids) {
      if (isCopy(project)) return [];
      const isLatest = generations.start();
      try {
        const items = await call('items.list', { projectId: project.id, includeDeleted: true, ...(ids ? { ids } : {}) });
        return isLatest() ? deletedOnly(items).filter((i) => i.projectId === project.id) : [];
      } catch {
        return [];
      }
    },
  };
}
