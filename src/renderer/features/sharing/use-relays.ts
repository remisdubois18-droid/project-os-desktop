/**
 * Données des écrans du relais (F3) : les lignes de relais de ce poste (`projectfile.relays`), rechargées après chaque écriture.
 * Un espace d'équipe refuse la méthode : l'écran n'a alors aucune ligne (rien n'est affiché, aucun message nouveau).
 */
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';

export function useRelays(): QueryState<ProjectRelayView[]> {
  return useQuery(async () => {
    try {
      return await call('projectfile.relays', {});
    } catch {
      return [];
    }
  }, []);
}
