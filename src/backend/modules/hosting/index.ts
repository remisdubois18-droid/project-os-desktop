/**
 * Module backend « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6).
 * Migrations : identifiants `hosting.NNNN_nom`. Méthodes d'API : `hosting.*` (contrat : src/core/contracts/api/hosting.ts).
 * Lance et administre le point de synchronisation du chantier K sans en réécrire le protocole ni le serveur ; jamais
 * d'écriture dans les tables ni les fichiers d'un autre module.
 */
import type { HostingApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const hostingModule: BackendModule = {
  id: 'hosting',
  migrations: [],
  createHandlers: (): Handlers<keyof HostingApi & string> => ({}),
};
