import { PosError } from '../../../../core/contracts/errors';
import type { WorkspaceSession } from '../../../workspace/session';

/**
 * Écriture de fond, hors de tout geste : elle attend la fin d'une opération en plusieurs étapes, qui l'annulerait avec elle. Le contenu déposé dans le
 * dossier de l'équipe, lui, ne s'annule pas.
 */
export async function quietTx<T>(s: WorkspaceSession, work: () => T): Promise<T> {
  while (!s.isClosed && s.inBatch) await new Promise((done) => setTimeout(done, 100));
  if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun Espace de travail n’est ouvert.');
  return s.tx(work);
}
