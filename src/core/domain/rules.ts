/** Contrôles de cohérence configurés sur un type d'objet (UC-11). */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { evaluateCondition, type ConditionSubject } from './conditions';

export interface RuleResult {
  errors: Issue[];
  warnings: Issue[];
}

export function evaluateRules(type: ObjectTypeDef, subject: ConditionSubject): RuleResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  for (const rule of type.rules ?? []) {
    if (evaluateCondition(rule.condition, subject, { fields: type.fields }).ok) continue;
    const issue = { path: `rules.${rule.key}`, message: rule.message };
    (rule.severity === 'error' ? errors : warnings).push(issue);
  }
  return { errors, warnings };
}

/**
 * Contrôles de la fiche projet (audit du 2026-12-16, FUN-N27) : `MethodDefinition.projectRules` évalués comme ceux d'un type, sur les
 * champs de la fiche (`title` = nom du projet, pas d'état). Règle unique, lue par `projects.create`, `projects.update` et la fiche.
 */
export function evaluateProjectRules(def: Pick<MethodDefinition, 'projectFields' | 'projectRules'>, subject: { name: string; fields: ConditionSubject['fields'] }): RuleResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  for (const rule of def.projectRules ?? []) {
    if (evaluateCondition(rule.condition, { title: subject.name, state: null, fields: subject.fields }, { fields: def.projectFields }).ok) continue;
    const issue = { path: `rules.${rule.key}`, message: rule.message };
    (rule.severity === 'error' ? errors : warnings).push(issue);
  }
  return { errors, warnings };
}
