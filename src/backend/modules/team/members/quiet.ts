import { PosError } from '../../../../core/contracts/errors';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { forgetIdentity } from '../keys/identity';

/**
 * Écriture de fond, hors de tout geste : elle attend la fin d'une opération en plusieurs étapes, qui l'annulerait avec elle. Le contenu déposé dans le
 * dossier de l'équipe, lui, ne s'annule pas.
 */
export async function quietTx<T>(s: WorkspaceSession, work: () => T): Promise<T> {
  while (!s.isClosed && s.inBatch) await new Promise((done) => setTimeout(done, 100));
  if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun Espace de travail n’est ouvert.');
  return s.tx(work);
}

/**
 * Oublie une identité dont la base ne se sert plus. Le coffre ne s'annule pas avec la base : dans une opération en plusieurs étapes, on attend qu'elle
 * soit validée. Un coffre qui refuse laisse une entrée sans usage, rien de plus.
 */
export function forgetOnceKept(s: WorkspaceSession, secrets: SecretStore, deviceId: string): void {
  const forget = (): void => {
    try {
      forgetIdentity(secrets, deviceId);
    } catch {
      /* voir plus haut */
    }
  };
  if (s.inBatch) s.onBatchEnd((committed) => void (committed && forget()));
  else forget();
}
