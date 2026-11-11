/**
 * Édition des règles de la méthode « Si… alors… » dans le Studio (SM-22, §18, §19, ARB-I-07) : fonctions pures sur la définition,
 * sans React ni appel au noyau. Une règle se lit en phrase : SI [question] [est / au moins] [valeur] ALORS [document, réunion,
 * question ou point] [devient obligatoire, devient facultatif, est ajouté, est retiré]. À l'écran : « règle de la méthode », jamais
 * « règle » seul. Aucune clé technique ne se montre.
 */
import type { MethodDefinition } from '../contracts/method';
import type { ConditionalRule, MethodRuleCondition, ObligationEffect, ObligationEffectKind, PointState } from '../contracts/method-v2';

export type { ConditionalRule, MethodRuleCondition, ObligationEffect, ObligationEffectKind, PointState };
export type Refusal = { refused: string };

const NOT_YET = (): never => {
  throw new Error('SM-22 : non implémenté');
};

export const EFFECT_LABELS: Record<ObligationEffectKind, string> = {
  require: 'devient obligatoire',
  make_optional: 'devient facultatif',
  include: 'est ajouté',
  exclude: 'est retiré',
};
export const POINT_STATE_LABELS: Record<PointState, string> = {
  approved: 'est accordé',
  refused: 'est refusé',
  derogated: 'est passé par exception',
  undecided: 'n’est pas encore décidé',
};

/** Un élément que l'effet peut viser. `readByCondition` : un point lu par une condition ne se vise jamais (ARB-I-07). */
export interface TargetChoice {
  kind: 'deliverable' | 'meeting' | 'projectField' | 'point';
  id: string;
  label: string;
  /** Effets permis sur cet élément (un point : « est ajouté » ou « est retiré » seulement). */
  effects: ObligationEffectKind[];
  readByCondition: boolean;
}

export const rulesOf = (def: MethodDefinition): ConditionalRule[] => [...(def.conditionalRules ?? [])];
export function targetChoices(def: MethodDefinition): TargetChoice[] {
  void def;
  return NOT_YET();
}
export function addRule(def: MethodDefinition, label: string): { def: MethodDefinition; ruleId: string } | Refusal {
  void def;
  void label;
  return NOT_YET();
}
export function updateRule(def: MethodDefinition, id: string, patch: { label?: string; when?: MethodRuleCondition; then?: ObligationEffect[] }): { def: MethodDefinition } | Refusal {
  void def;
  void id;
  void patch;
  return NOT_YET();
}
export function duplicateRule(def: MethodDefinition, id: string): { def: MethodDefinition; ruleId: string } | Refusal {
  void def;
  void id;
  return NOT_YET();
}
export function removeRule(def: MethodDefinition, id: string): MethodDefinition {
  void def;
  void id;
  return NOT_YET();
}
/** La règle de la méthode qui lit cette question, ou `undefined`. */
export function ruleReadingField(def: MethodDefinition, fieldKey: string): ConditionalRule | undefined {
  void def;
  void fieldKey;
  return NOT_YET();
}
/** Retirer une question lue par une règle de la méthode est refusé (§40). `null` : permis. */
export function fieldRemovalRefusal(def: MethodDefinition, fieldKey: string): Refusal | null {
  void def;
  void fieldKey;
  return NOT_YET();
}
/** Retirer un point cité par une règle de la méthode (condition ou effet) est refusé ; dit aussi ce qui sera détaché. `null` : permis. */
export function pointRemovalRefusal(def: MethodDefinition, pointId: string): Refusal | null {
  void def;
  void pointId;
  return NOT_YET();
}
/** La règle, en phrase : « Si … alors … », puis « En clair ». */
export function ruleSentence(def: MethodDefinition, rule: ConditionalRule): { when: string; then: string[]; inClear: string } {
  void def;
  void rule;
  return NOT_YET();
}
export function ruleProblems(def: MethodDefinition, rule: ConditionalRule): string[] {
  void def;
  void rule;
  return NOT_YET();
}
/** Deux règles de la méthode qui visent le même élément en sens contraire (obligatoire / facultatif, ajouté / retiré) : dit à l'écran, « obligatoire » l'emporte. */
export function possibleContradictions(def: MethodDefinition): { targetId: string; text: string }[] {
  void def;
  return NOT_YET();
}
