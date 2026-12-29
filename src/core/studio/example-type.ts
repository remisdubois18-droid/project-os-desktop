/** Types d'exemple des espaces facultatifs (D-799, D-801). */
import type { FieldDef, MethodDefinition, ObjectTypeDef, RuleDef, WorkflowDef } from '../contracts/method';
import { uniqueFieldKey, uniqueRefPrefix } from './editing';

/** Contrôle d'un type : la fin ne précède pas le début (D-868). Une des deux dates vide : rien à dire. */
export function endAfterStart(start: string, end: string, message: string): RuleDef {
  const empty = (field: string): RuleDef['condition'] => ({ op: 'not', condition: { op: 'filled', field } });
  return { key: 'fin_apres_debut', severity: 'error', message, condition: { op: 'any', conditions: [empty(start), empty(end), { op: 'gte', field: end, otherField: start }] } };
}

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

/**
 * Complète un type que la méthode a déjà (D-791) : un champ de même clé et de même genre est repris, les autres sont ajoutés, sous une clé
 * libre. Rend la clé tenue par chaque champ demandé.
 */
export function addMissingFields(type: ObjectTypeDef, fields: readonly FieldDef[]): Map<string, string> {
  const keys = new Map<string, string>();
  for (const f of fields) {
    const own = type.fields.find((x) => x.key === f.key && x.type === f.type && x.refType === f.refType && !x.formula);
    const key = own?.key ?? (type.fields.some((x) => x.key === f.key) ? uniqueFieldKey(f.label, type.fields) : f.key);
    if (!own) type.fields.push({ ...structuredClone(f), key });
    keys.set(f.key, key);
  }
  return keys;
}
