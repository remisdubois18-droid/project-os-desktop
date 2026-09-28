/**
 * Module backend « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Migrations : identifiants `recordings.NNNN_nom`. Méthodes d'API : `recordings.*` (contrat :
 * src/core/contracts/api/recordings.ts). Fichiers audio : `files/recordings/<réunion>/`, copiés par `copyFileAtomic`
 * (`src/backend/util/files.ts`, coordination). Envoi à un moteur externe : méthode `providers.*` appelée par le
 * dispatcher (`ctx.app.call`), jamais un second client dans ce module.
 */
import type { RecordingsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const recordingsModule: BackendModule = {
  id: 'recordings',
  migrations: [],
  createHandlers: (): Handlers<keyof RecordingsApi & string> => ({}),
};
