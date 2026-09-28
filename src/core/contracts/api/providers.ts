/**
 * CONTRAT DE MODULE « providers » — responsable : Chantier M — Fournisseurs (UC-39 outils, UC-40, UC-41 ; plus tard
 * UC-31). Les méthodes de ce module sont préfixées par `providers.`. Seul le responsable du module modifie ce fichier.
 * Décisions R-18, R-19, R-26, R-27 ; régime des écritures : RC-01 (`docs/coordination/REGISTRE_DECISIONS.md`).
 */
import { type ModuleApi } from './common';

export const providersParams = {} as const;

export interface ProvidersResults {}

export type ProvidersApi = ModuleApi<typeof providersParams, ProvidersResults>;
