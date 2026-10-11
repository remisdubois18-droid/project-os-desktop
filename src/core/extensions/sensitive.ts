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
 * transition vers un état terminé → `terminal_state_decision` ; les autres, aucune.
 *
 * `overwrite_both_sides` (M3-N-3) : la révision de base empêche d'écraser une valeur changée APRÈS la révision donnée,
 * mais l'extension choisit cette révision. Le courtier n'accepte donc une modification ou un changement d'état que sur une
 * révision de base **remise à l'extension pendant l'exécution** (`items.get`, `items.list`) : sinon, la proposition est
 * refusée avant tout appel au noyau (LN3-1), réponse unique ; l'application par politique le revérifie.
 * Limite : une extension qui relit l'objet puis écrit décide seule de l'écrasement d'une valeur changée par une personne
 * avant cette relecture — c'est ce que l'accord « Appliquer sans confirmation » lui confie.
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

/**
 * Motif, rendu au code, d'une proposition laissée en attente alors qu'un accord « Appliquer sans confirmation » la
 * couvre (M3-N-1) : liste FERMÉE, sans texte. Le texte exact n'est écrit qu'au journal des appels.
 * - `confirmation_required` : opération sensible, accord « Proposer des écritures » absent, version qui relaie la
 *   sortie d'une IA (EC-53), ou accord réseau en vigueur (SEC-G-1, CH-86) ;
 * - `not_read` : révision de base non remise à l'extension pendant l'exécution — défense en profondeur, inatteignable
 *   depuis LN3-1 (une telle proposition est refusée avant sa création) ;
 * - `refused` : application refusée (noyau, règle bloquante, contrôle d'accès du compte).
 */
export const EXTENSION_PENDING_REASONS = ['confirmation_required', 'not_read', 'refused'] as const;
export type ExtensionPendingReason = (typeof EXTENSION_PENDING_REASONS)[number];
