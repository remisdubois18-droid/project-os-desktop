/**
 * Données des écrans du relais (F3) : les lignes de relais de ce poste (`projectfile.relays`), rechargées après chaque écriture.
 * Un espace d'équipe ou un compte sans droit : l'écran n'a aucune ligne, sans appel donc sans refus inscrit (rien n'est affiché, aucun message nouveau).
 */
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { callIfAllowed } from '../../components/permissions';
import { useQuery, type QueryState } from '../../api/hooks';

export function useRelays(): QueryState<ProjectRelayView[]> {
  return useQuery(async () => {
    // Droit lu sans trace avant l'appel : un compte limité (ou un espace d'équipe) n'a aucun refus inscrit au Journal pour un
    // écran qui l'appelle « pour voir » (MC69-U-2) ; sans droit, aucune ligne.
    try {
      return (await callIfAllowed('projectfile.relays', {})) ?? [];
    } catch {
      return [];
    }
  }, []);
}
