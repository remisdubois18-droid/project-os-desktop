/**
 * Budget d’un projet à partir de sa méthode, de ses éléments et de sa fiche : une seule recette d’appel de `computeBudget`.
 * Les pièces d’achat liées aux lignes sont lues dans la même liste d’éléments.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { procurementBudgetFeed, toBudgetExtra } from '../procurement/budget-feed';
import { resolveProcurementConfig } from '../procurement/config';
import { vatOf } from '../vat';
import { computeBudget } from './budget';
import { resolveFinanceConfig } from './config';

export function projectBudget(def: MethodDefinition, items: Item[], projectFields: FieldValues): BudgetSummary {
  return computeBudget(def, resolveFinanceConfig(def), items, projectFields, toBudgetExtra(procurementBudgetFeed(def, resolveProcurementConfig(def), items, vatOf(projectFields))));
}
