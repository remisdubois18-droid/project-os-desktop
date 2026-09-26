/**
 * CONTRAT DE MODULE « risks » — responsable : Chantier E — Risques (UC-17).
 * Les méthodes de ce module sont préfixées par `risks.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const risksParams = {} as const;

export interface RisksResults {}

export type RisksApi = ModuleApi<typeof risksParams, RisksResults>;
