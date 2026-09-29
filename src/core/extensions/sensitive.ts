/**
 * Correspondance des écritures d'une extension avec la liste commune des opérations sensibles (D3-4, RC-04 ;
 * `src/core/contracts/sensitive-operations.ts`, tenue par la coordination ; ADR-N9). Aucune recopie des identifiants ni
 * des libellés : seuls les identifiants de la liste commune sont cités, et un test d'équivalence le vérifie.
 *
 * Une opération d'une catégorie sensible n'est **jamais appliquée par politique** : elle reste une proposition en
 * attente de la validation d'une personne (le noyau le vérifie aussi pour une transition vers un état terminé).
 */
import {
  MINIMUM_SENSITIVE_OPERATION_CATEGORIES,
  SENSITIVE_OPERATION_CATEGORY_IDS,
  type SensitiveOperationCategoryId,
} from '../contracts/sensitive-operations';

/** Écriture proposée par une extension (propositions du noyau, P3-6). */
export type ExtensionWriteKind = 'create' | 'update' | 'transition' | 'delete';

/**
 * Catégories sensibles d'une écriture proposée : suppression → `deletion` (jamais proposée par une extension) ;
 * transition vers un état terminé → `terminal_state_decision` ; les autres, aucune (l'écrasement d'une valeur changée
 * entre-temps est refusé par la révision de base : `overwrite_both_sides` ne peut pas se produire).
 */
export function extensionWriteCategories(kind: ExtensionWriteKind, target: { terminal?: boolean } = {}): SensitiveOperationCategoryId[] {
  if (kind === 'delete') return ['deletion'];
  if (kind === 'transition' && target.terminal) return ['terminal_state_decision'];
  return [];
}

/**
 * Catégories toujours confirmées par une personne pour les écritures d'une extension : le minimum de RC-04, et
 * `scope_changed` (périmètre de l'accord modifié depuis la politique : un nouvel accord la remplace, l'ancien est retiré).
 */
export const EXTENSION_CONFIRMED_CATEGORIES: readonly SensitiveOperationCategoryId[] = [...MINIMUM_SENSITIVE_OPERATION_CATEGORIES, 'scope_changed'];

/** Vrai si l'écriture peut être appliquée par politique (aucune catégorie confirmée). */
export function extensionWriteAppliable(categories: readonly SensitiveOperationCategoryId[]): boolean {
  return !categories.some((c) => EXTENSION_CONFIRMED_CATEGORIES.includes(c));
}

/** Identifiants connus de la liste commune (contrôle d'équivalence). */
export function isCommonCategory(id: string): id is SensitiveOperationCategoryId {
  return (SENSITIVE_OPERATION_CATEGORY_IDS as readonly string[]).includes(id);
}
