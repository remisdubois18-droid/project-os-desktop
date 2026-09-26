/** Accès en lecture aux éléments d'une définition de méthode. */
import type { MethodDefinition, ObjectTypeDef, RoleKey, StateCategory, WorkflowDef, WorkflowStateDef } from '../contracts/method';
import type { FieldValues } from '../contracts/entities';

export function findType(method: MethodDefinition, typeKey: string): ObjectTypeDef | undefined {
  return method.objectTypes.find((t) => t.key === typeKey);
}

export function findWorkflow(method: MethodDefinition, typeKey: string): WorkflowDef | undefined {
  const type = findType(method, typeKey);
  if (!type?.workflow) return undefined;
  return method.workflows.find((w) => w.key === type.workflow);
}

export function findState(workflow: WorkflowDef | undefined, stateKey: string | null): WorkflowStateDef | undefined {
  if (!workflow || stateKey === null) return undefined;
  return workflow.states.find((s) => s.key === stateKey);
}

export function stateCategory(method: MethodDefinition, typeKey: string, stateKey: string | null): StateCategory | null {
  return findState(findWorkflow(method, typeKey), stateKey)?.category ?? null;
}

/** Valeur d'un champ désigné par un rôle (ex. `due`), si le type déclare ce rôle. */
export function roleValue(type: ObjectTypeDef | undefined, role: RoleKey, fields: FieldValues): unknown {
  const key = type?.roles?.[role];
  return key ? fields[key] : undefined;
}

export function roleField(type: ObjectTypeDef | undefined, role: RoleKey) {
  const key = type?.roles?.[role];
  return key ? type?.fields.find((f) => f.key === key) : undefined;
}

export function typesWithTrait(method: MethodDefinition, trait: ObjectTypeDef['traits'][number]): ObjectTypeDef[] {
  return method.objectTypes.filter((t) => t.traits.includes(trait));
}
