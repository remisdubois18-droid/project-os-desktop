/** Données des écrans du relais (F3) : les lignes de relais de ce poste (`projectfile.relays`), rechargées après chaque écriture. */
import { useMemo } from 'react';
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { toIsoDate } from '../../../core/domain/dates';
import { relayDueText } from '../../../core/domain/relay-text';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { useLateUnit } from '../../components/late-days';

export function useRelays(): QueryState<ProjectRelayView[]> {
  const q = useQuery(() => call('projectfile.relays', {}), []);
  const unit = useLateUnit();
  // Le service écrit l'échéance en jours de travail ; la personne peut compter ses retards en jours du calendrier (D-620).
  const data = useMemo(() => q.data?.map((r) => ({ ...r, due: { ...r.due, text: relayDueText(r, toIsoDate(new Date()), unit) } })), [q.data, unit]);
  // `error` et `status` restent des accesseurs : les lire ici dirait qu'un écran montre l'erreur, et l'encart commun se tairait.
  return {
    data,
    loading: q.loading,
    failed: q.failed,
    reload: q.reload,
    get error() {
      return q.error;
    },
    get status() {
      return q.status;
    },
  };
}
