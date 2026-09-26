/** Contrôles de cohérence configurés sur un type d'objet (UC-11). */
import type { Issue } from '../contracts/errors';
import type { ObjectTypeDef } from '../contracts/method';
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
