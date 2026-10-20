/**
 * Contexte de l'assistant « Administration — configuration » (fiche `assistants-projet-admin` v8, §2.3). Bouchon de la
 * tranche T0 : rien n'est lu ni assemblé, `UNSUPPORTED`. Le moteur (T2) n'enverra que les versions **publiées** des
 * méthodes (`methods.list`, `methods.get`) ; jamais d'objet de projet, de brouillon de méthode, ni de donnée `access.*`
 * ou `history.list`.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { ContextBuilder } from './types';

export const ADMIN_CONTEXT_UNAVAILABLE = 'L’assistant « Administration — configuration » n’est pas encore disponible dans cette version : rien n’a été lu ni envoyé.';

export const adminContext: ContextBuilder = {
  assistant: 'administration',
  build: () => Promise.reject(new PosError('UNSUPPORTED', ADMIN_CONTEXT_UNAVAILABLE)),
};
