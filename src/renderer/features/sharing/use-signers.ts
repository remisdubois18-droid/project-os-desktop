/**
 * Données du bloc « Personnes reconnues » (F1B) : les personnes reconnues par ce poste et l'état du repère de cet ordinateur. Lecture
 * seule, droit lu sans trace avant chaque appel facultatif (`callIfAllowed`) : un compte limité ou un espace d'équipe n'a aucun refus
 * inscrit au Journal pour un écran qui regarde ; sans droit, rien n'est affiché. Aucune clé n'est créée par ces lectures.
 */
import type { ProjectSignerSelf, ProjectSignerView } from '../../../core/contracts/api/projectfile';
import { callIfAllowed } from '../../components/permissions';
import { useQuery, type QueryState } from '../../api/hooks';

export interface SignersData {
  signers: QueryState<ProjectSignerView[]>;
  self: QueryState<ProjectSignerSelf | null>;
  reload: () => void;
}

export function useSigners(enabled: boolean): SignersData {
  const signers = useQuery(async () => {
    if (!enabled) return [];
    try {
      return (await callIfAllowed('projectfile.signers', {})) ?? [];
    } catch {
      return [];
    }
  }, [enabled]);
  const self = useQuery(async () => {
    if (!enabled) return null;
    try {
      return await callIfAllowed('projectfile.signer', {});
    } catch {
      return null;
    }
  }, [enabled]);
  return {
    signers,
    self,
    reload: () => {
      signers.reload();
      self.reload();
    },
  };
}
