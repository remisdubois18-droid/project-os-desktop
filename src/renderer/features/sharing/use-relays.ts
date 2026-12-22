/** Données des écrans du relais (F3) : les lignes de relais de ce poste (`projectfile.relays`), rechargées après chaque écriture. */
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';

export function useRelays(): QueryState<ProjectRelayView[]> {
  return useQuery(() => call('projectfile.relays', {}), []);
}
