/**
 * CONTRAT PARTAGÉ — liste commune des catégories d'opérations sensibles (RC-04 ; écart EC-47 ; D3-4 du moment A des
 * missions 3). Responsable : coordination (un seul emplacement ; aucune seconde liste).
 *
 * Régime « application par politique » (règle 5 de `docs/CONTRACTS.md`, RC-01, RC-04) : un connecteur, un import
 * planifié, une extension ou un automatisme **non IA** peut appliquer des écritures sans confirmation ligne à ligne,
 * **sauf** les opérations de ces catégories, toujours confirmées. Une politique peut en désigner davantage, jamais moins
 * que le minimum de RC-04. Chaque consommateur garde sa correspondance entre ses opérations et ces catégories (connecteurs
 * : `src/core/connectors/policy.ts`, M ; extensions : N) ; il ne recopie ni les identifiants ni les libellés.
 * Valeurs prudentes par défaut, réversibles ; aucune règle métier d'une organisation.
 */

export interface SensitiveOperationCategory {
  /** Identifiant stable (jamais réattribué). */
  id: SensitiveOperationCategoryId;
  /** Libellé lisible (écran de politique, motif d'une confirmation demandée). */
  label: string;
  /** `true` : minimum de RC-04, valable pour tout domaine ; `false` : ajoutée par la conception d'un domaine. */
  minimum: boolean;
  /** Domaine qui l'a introduite quand elle n'est pas du minimum (`docs/conception/FOURNISSEURS.md` §3.1). */
  domain?: string;
}

export const SENSITIVE_OPERATION_CATEGORY_IDS = [
  'deletion',
  'overwrite_both_sides',
  'terminal_state_decision',
  'first_synchronisation',
  'scope_changed',
] as const;
export type SensitiveOperationCategoryId = (typeof SENSITIVE_OPERATION_CATEGORY_IDS)[number];

export const SENSITIVE_OPERATION_CATEGORIES: readonly SensitiveOperationCategory[] = [
  { id: 'deletion', label: 'Suppression ou archivage d’un objet, retrait d’une ligne ou d’un lien', minimum: true },
  { id: 'overwrite_both_sides', label: 'Écrasement d’une valeur modifiée des deux côtés', minimum: true },
  { id: 'terminal_state_decision', label: 'Décision arrivant dans un état terminé', minimum: true },
  {
    id: 'first_synchronisation',
    label: 'Première synchronisation (premier envoi hors du poste ou premier rapprochement)',
    minimum: false,
    domain: 'connecteurs',
  },
  { id: 'scope_changed', label: 'Périmètre modifié depuis l’accord de la politique', minimum: false, domain: 'connecteurs' },
];

/** Minimum de RC-04, appliqué à défaut de choix de la politique. */
export const MINIMUM_SENSITIVE_OPERATION_CATEGORIES: readonly SensitiveOperationCategoryId[] = SENSITIVE_OPERATION_CATEGORIES.filter(
  (c) => c.minimum,
).map((c) => c.id);

export function sensitiveOperationLabel(id: SensitiveOperationCategoryId): string {
  return SENSITIVE_OPERATION_CATEGORIES.find((c) => c.id === id)!.label;
}
