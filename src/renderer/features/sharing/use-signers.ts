/**
 * Données du bloc « Personnes reconnues » (F1B) : les personnes reconnues par ce poste et l'état du repère de cet ordinateur. Aucune clé
 * n'est créée par ces lectures.
 */
import type { ProjectSignerSelf, ProjectSignerView } from '../../../core/contracts/api/projectfile';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';

export interface SignersData {
  signers: QueryState<ProjectSignerView[]>;
  self: QueryState<ProjectSignerSelf | null>;
  reload: () => void;
}

export function useSigners(): SignersData {
  const signers = useQuery(() => call('projectfile.signers', {}), [], exceptProjectContent);
  const self = useQuery(() => call('projectfile.signer', {}), [], exceptProjectContent);
  return {
    signers,
    self,
    reload: () => {
      signers.reload();
      self.reload();
    },
  };
}
