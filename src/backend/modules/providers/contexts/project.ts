/**
 * Contexte de l'assistant « Projet — questions et point » (fiche `assistants-projet-admin` v8, §2.2 et §2.2.1). Bouchon
 * de la tranche T0 : rien n'est lu ni assemblé, `UNSUPPORTED`. Le moteur (T1) appliquera la règle des lectures (D9 = A :
 * projet entier lisible, un appel `items.list` par type, types lus seulement objet par objet jamais envoyés), sans
 * `filterResult`.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { ContextBuilder } from './types';

export const PROJECT_CONTEXT_UNAVAILABLE = 'L’assistant « Projet — questions et point » n’est pas encore disponible dans cette version : rien n’a été lu ni envoyé.';

export const projectContext: ContextBuilder = {
  assistant: 'project',
  build: () => Promise.reject(new PosError('UNSUPPORTED', PROJECT_CONTEXT_UNAVAILABLE)),
};
