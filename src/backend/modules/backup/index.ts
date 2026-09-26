/**
 * Module backend « backup » — responsable : Chantier A — Résilience de l'espace (UC-03, UC-37).
 * Migrations : identifiants `backup.NNNN_nom`. Méthodes d'API : `backup.*` (contrat : src/core/contracts/api/backup.ts).
 */
import type { BackupApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const backupModule: BackendModule = {
  id: 'backup',
  migrations: [],
  createHandlers: (): Handlers<keyof BackupApi & string> => ({}),
};
