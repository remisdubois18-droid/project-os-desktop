/**
 * CONTRAT DE MODULE « sync » — responsable : Chantier K — Collaboration (UC-42 : point de synchronisation de l'équipe).
 * Les méthodes de ce module sont préfixées par `sync.`. Seul le responsable du module modifie ce fichier.
 * Décisions R-02, R-03, R-22 (hébergement au choix de l'équipe, aucun fournisseur imposé) ; aucun identifiant ni jeton
 * dans l'espace, la sauvegarde ou l'export ; rien n'est activé pour un espace individuel (`docs/conception/COLLABORATION.md`).
 */
import { type ModuleApi } from './common';

export const syncParams = {} as const;

export interface SyncResults {}

export type SyncApi = ModuleApi<typeof syncParams, SyncResults>;
