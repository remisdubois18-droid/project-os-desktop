/**
 * CONTRAT DE MODULE « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Les méthodes de ce module sont préfixées par `connectors.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const connectorsParams = {} as const;

export interface ConnectorsResults {}

export type ConnectorsApi = ModuleApi<typeof connectorsParams, ConnectorsResults>;
