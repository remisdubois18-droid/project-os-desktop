/** Ouverture d'une fiche par son lien (D-1105) : l'élément est relu d'abord, et un refus se dit en clair. */
import type { LaunchRequest } from '../../core/ui/launch-request';
import { callQuietly } from '../api/client';
import type { Route } from './navigation';

export const LINK_NOT_HERE = 'Cette fiche n’est pas dans l’Espace de travail ouvert, ou elle n’est pas partagée avec vous.';
export const LINK_TRASHED = 'Cette fiche est à la corbeille.';

export async function routeOfLink({ projectId, itemId }: Extract<LaunchRequest, { kind: 'item' }>): Promise<{ route: Route } | { why: string }> {
  const item = await callQuietly('items.get', { id: itemId }).catch(() => null);
  if (!item || item.projectId !== projectId) return { why: LINK_NOT_HERE };
  return item.deletedAt ? { why: LINK_TRASHED } : { route: { kind: 'project', projectId, itemId } };
}
