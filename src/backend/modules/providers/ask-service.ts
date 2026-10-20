/**
 * Moteur des demandes aux assistants « Projet » et « Administration » (UC-41 ; fiche `assistants-projet-admin` v8).
 *
 * **Bouchon de la tranche T0** : `providers.askPreview`, `providers.ask` et `providers.askRuns` répondent
 * `UNSUPPORTED`, sans rien lire, écrire ni envoyer. Le moteur vient avec T1 (Projet) et T2 (Administration), qui
 * remplacent ce bouchon **sans modifier `service.ts`** : ils passent par le registre des envois (`RunLedger` :
 * connexion, requête avec la clé liée à l'adresse, envoi, relecture de la connexion, épuration, traces), par les
 * constructeurs de contexte (`contexts/`), et prennent l'acteur dans le compte choisi (« Choisissez votre compte pour
 * utiliser l'assistant. » en équipe sans compte choisi).
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { AskInput, AskPreview, AskResult, AskRun, AskSendInput } from '../../../core/contracts/api/providers';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import type { RunLedger } from './service';

/** Message du bouchon (T0) : aucune donnée lue ni envoyée. */
export const ASK_UNAVAILABLE = 'Les assistants « Projet » et « Administration » ne sont pas encore disponibles dans cette version : rien n’a été lu ni envoyé.';

const unavailable = (): never => {
  throw new PosError('UNSUPPORTED', ASK_UNAVAILABLE);
};

export class AskService {
  constructor(
    readonly session: WorkspaceSession,
    /** Registre des envois de `ProviderService` (seul accès aux connexions, aux clés et aux traces). */
    readonly ledger: RunLedger,
    /** Appel d'API par le dispatcher (contrôles et filtres du compte appelant compris). */
    readonly call: <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>,
  ) {}

  askPreview(_p: AskInput): Promise<AskPreview> {
    return Promise.resolve().then(unavailable);
  }

  ask(_p: AskSendInput): Promise<AskResult> {
    return Promise.resolve().then(unavailable);
  }

  askRuns(_p: { projectId?: string | undefined; configId?: string | undefined; assistant?: string | undefined }): AskRun[] {
    return unavailable();
  }
}
