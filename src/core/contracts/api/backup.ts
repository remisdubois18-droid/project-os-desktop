/**
 * CONTRAT DE MODULE « backup » — responsable : Chantier A — Résilience de l'espace (UC-03, UC-37).
 * Les méthodes de ce module sont préfixées par `backup.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const backupParams = {} as const;

export interface BackupResults {}

export type BackupApi = ModuleApi<typeof backupParams, BackupResults>;
