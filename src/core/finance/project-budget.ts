/**
 * Budget d'un projet à partir de sa méthode, de ses éléments et de la fiche du projet : la configuration du module Finance est
 * résolue ici, puis le calcul du noyau (`computeBudget`) est appliqué — une seule recette d'appel (COORD-FUITES-D268, relance 4,
 * m5), employée par le module Finance (budget du projet entier) et par le filtre d'accès (budget recalculé sur les seules lignes
 * qu'un compte lit) : les deux ne peuvent pas diverger.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { computeBudget } from './budget';
import { resolveFinanceConfig } from './config';

export function projectBudget(def: MethodDefinition, items: Item[], projectFields: FieldValues): BudgetSummary {
  return computeBudget(def, resolveFinanceConfig(def), items, projectFields);
}
