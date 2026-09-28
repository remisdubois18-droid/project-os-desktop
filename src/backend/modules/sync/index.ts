/**
 * Module backend « sync » — responsable : Chantier K — Collaboration (UC-42).
 * Migrations : identifiants `sync.NNNN_nom`. Méthodes d'API : `sync.*` (contrat : src/core/contracts/api/sync.ts).
 * Jeton du poste : coffre du poste `ctx.secrets` (clés `sync/<nom>`), lié à son adresse par `bindSecret`
 * (`src/core/providers/secret-binding.ts`, M) ; jamais dans l'espace. Client HTTP : `boundedFetch` (M).
 */
import type { SyncApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const syncModule: BackendModule = {
  id: 'sync',
  migrations: [],
  createHandlers: (): Handlers<keyof SyncApi & string> => ({}),
};
