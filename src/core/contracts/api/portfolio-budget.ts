/**
 * CONTRAT DE MODULE « portfolio », partie « budget par année » (D-1535, D-1536) : le budget de tous les projets, année civile par année civile.
 * Rien n'est enregistré : chaque projet donne le tableau « Par année » de son budget et son argent à recevoir ; l'écran et le fichier les
 * réunissent par la même règle (`core/portfolio/budget-years.ts`).
 */
import { z } from 'zod';
import type { Id, UnreadableCount } from '../entities';
import type { ModuleApi } from './common';

/** Dans l'ordre des colonnes. `toFund` : prévu moins l'argent reçu ou attendu. */
export const BUDGET_YEAR_MEASURES = ['planned', 'committed', 'actual', 'received', 'expected', 'toFund'] as const;
export type BudgetYearMeasure = (typeof BUDGET_YEAR_MEASURES)[number];
/** `null` : la méthode ne suit pas ce montant. Ce n'est pas zéro. */
export type BudgetYearAmounts = Record<BudgetYearMeasure, number | null>;

export interface BudgetYearRow {
  /** « 2028 », `UNALLOCATED_KEY`, `UNKNOWN_YEAR_KEY`, ou vide : « Sans année ». */
  key: string;
  amounts: BudgetYearAmounts;
}

export interface ProjectBudgetYears {
  projectId: Id;
  code: string | null;
  name: string;
  program: { id: Id; name: string } | null;
  /** Devise du budget, avec HT ou TTC quand le projet gère la TVA. */
  currency: string;
  /** Vide : aucun montant. */
  rows: BudgetYearRow[];
  /** La méthode suit l'argent à recevoir, dans la même monnaie. */
  income: boolean;
  /** Argent à recevoir laissé de côté : il n'est pas dans la monnaie du budget. */
  otherMoney: string | null;
}

export interface PortfolioBudgetYears {
  projects: ProjectBudgetYears[];
  unreadable?: UnreadableCount[];
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');

export const portfolioBudgetParams = {
  'portfolio.budgetYears': z.strictObject({ today: isoDate, includeClosed: z.boolean() }),
} as const;

export interface PortfolioBudgetResults {
  'portfolio.budgetYears': PortfolioBudgetYears;
}
export type PortfolioBudgetApi = ModuleApi<typeof portfolioBudgetParams, PortfolioBudgetResults>;
