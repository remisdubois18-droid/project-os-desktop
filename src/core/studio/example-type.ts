/** Types d'exemple des espaces facultatifs (D-799, D-801). */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { uniqueRefPrefix } from './editing';

/** Ajoute un type d'exemple s'il manque : clé libre, préfixe libre, statuts sans écraser ceux d'une autre clé. */
export function addExampleType(def: MethodDefinition, type: ObjectTypeDef, workflow?: WorkflowDef): string {
  const taken = new Set(def.objectTypes.map((t) => t.key));
  let key = type.key;
  for (let n = 2; taken.has(key); n++) key = `${type.key}_${n}`;
  const next: ObjectTypeDef = { ...structuredClone(type), key };
  const prefixes = def.objectTypes.map((t) => t.refPrefix);
  if (prefixes.includes(next.refPrefix)) next.refPrefix = uniqueRefPrefix(next.label, prefixes);
  if (workflow) {
    const flows = new Set(def.workflows.map((w) => w.key));
    let flow = workflow.key;
    for (let n = 2; flows.has(flow); n++) flow = `${workflow.key}_${n}`;
    def.workflows.push({ ...structuredClone(workflow), key: flow });
    next.workflow = flow;
  }
  def.objectTypes.push(next);
  return key;
}
