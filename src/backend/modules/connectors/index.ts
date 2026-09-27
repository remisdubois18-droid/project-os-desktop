/**
 * Module backend « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Migrations : identifiants `connectors.NNNN_nom`. Méthodes d'API : `connectors.*` (contrat : src/core/contracts/api/connectors.ts).
 */
import type { ConnectorsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const connectorsModule: BackendModule = {
  id: 'connectors',
  migrations: [],
  createHandlers: (): Handlers<keyof ConnectorsApi & string> => ({}),
};
