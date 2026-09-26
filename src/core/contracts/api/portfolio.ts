/**
 * CONTRAT DE MODULE « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Les méthodes de ce module sont préfixées par `portfolio.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const portfolioParams = {} as const;

export interface PortfolioResults {}

export type PortfolioApi = ModuleApi<typeof portfolioParams, PortfolioResults>;
