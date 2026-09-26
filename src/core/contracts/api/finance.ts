/**
 * CONTRAT DE MODULE « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Les méthodes de ce module sont préfixées par `finance.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const financeParams = {} as const;

export interface FinanceResults {}

export type FinanceApi = ModuleApi<typeof financeParams, FinanceResults>;
