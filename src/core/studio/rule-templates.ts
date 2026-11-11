/**
 * Modèles de règles de la méthode (SM-22, §19) : génériques, sans règle propre à une organisation. Un modèle remplit une règle ; la
 * personne choisit ensuite la question, la valeur et l'élément visé. Modèles : criticité, type de projet, budget, fournisseur,
 * données personnelles, décision d'un point.
 */
import type { MethodDefinition } from '../contracts/method';
import type { ConditionalRule } from '../contracts/method-v2';

export interface RuleTemplate {
  key: string;
  label: string;
  /** Ce que dit le modèle, en une phrase. */
  help: string;
}
export const RULE_TEMPLATES: readonly RuleTemplate[] = [];

/** Règle de la méthode tirée du modèle, avec les questions de la méthode quand elles existent ; `null` : aucune question du genre à proposer. */
export function ruleFromTemplate(def: MethodDefinition, templateKey: string, id: string): ConditionalRule | null {
  void def;
  void templateKey;
  void id;
  throw new Error('SM-22 : non implémenté');
}
