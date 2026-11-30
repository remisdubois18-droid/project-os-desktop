/**
 * Budget d'un projet à partir de sa méthode, de ses éléments et de la fiche du projet : la configuration du module Finance est
 * résolue ici, puis le calcul du noyau (`computeBudget`) est appliqué — une seule recette d'appel (COORD-FUITES-D268, relance 4,
 * m5), employée par le module Finance (budget du projet entier) et par le filtre d'accès (budget recalculé sur les seules lignes
 * qu'un compte lit) : les deux ne peuvent pas diverger. Sous-étape 4c-3 de BAO-8 (D-274, CH-179 a) : les pièces d'achat liées aux
 * lignes (module des achats, calcul pur) sont lues dans la **même liste d'éléments** et passées en `extra` ; le filtre d'accès n'y
 * laisse que les pièces qu'un compte lit.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { procurementBudgetFeed, toBudgetExtra } from '../procurement/budget-feed';
import { resolveProcurementConfig } from '../procurement/config';
import { computeBudget } from './budget';
import { resolveFinanceConfig } from './config';

export function projectBudget(def: MethodDefinition, items: Item[], projectFields: FieldValues): BudgetSummary {
  return computeBudget(def, resolveFinanceConfig(def), items, projectFields, toBudgetExtra(procurementBudgetFeed(def, resolveProcurementConfig(def), items)));
}
