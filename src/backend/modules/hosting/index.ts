/**
 * Module backend « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6).
 * Migrations : identifiants `hosting.NNNN_nom`. Méthodes d'API : `hosting.*` (contrat : src/core/contracts/api/hosting.ts).
 * Lance et administre le point de synchronisation du chantier K sans en réécrire le protocole ni le serveur ; jamais
 * d'écriture dans les tables ni les fichiers d'un autre module.
 *
 * Commit « contrat seul » (NOUVEAU-V7-03) : les méthodes répondent « non disponible » tant que l'implémentation n'est
 * pas livrée.
 */
import type { HostingApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { BackendModule, Handlers } from '../types';

const notYet = (): never => {
  throw new PosError('UNSUPPORTED', 'Le point de synchronisation sur ce poste n’est pas encore disponible dans cette version.');
};

export const hostingModule: BackendModule = {
  id: 'hosting',
  migrations: [],
  // Tout est propre au poste (NOUVEAU-V7-07, V7-15) : jamais capté, jamais envoyé par `sync.join`.
  replication: { uncapturedMethods: ['hosting.*'] },
  createHandlers: (): Handlers<keyof HostingApi & string> => ({
    'hosting.localStatus': notYet,
    'hosting.createLocal': notYet,
    'hosting.startLocal': notYet,
    'hosting.stopLocal': notYet,
    'hosting.renewBootstrapToken': notYet,
    'hosting.forgetLocal': notYet,
    'hosting.backupPoint': notYet,
    'hosting.restorePoint': notYet,
  }),
};
