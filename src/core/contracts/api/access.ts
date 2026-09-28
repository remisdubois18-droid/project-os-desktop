/**
 * CONTRAT DE MODULE « access » — responsable : Chantier K — Collaboration (UC-36 comptes, rôles et permissions ;
 * préparation d'UC-42). Les méthodes de ce module sont préfixées par `access.`. Seul le responsable du module modifie
 * ce fichier. Décision R-21 : rôles et permissions personnalisables, catalogue de capacités, refus par défaut.
 */
import { type ModuleApi } from './common';

export const accessParams = {} as const;

export interface AccessResults {}

export type AccessApi = ModuleApi<typeof accessParams, AccessResults>;
