/** Choix offerts par le Studio pour le bloc d'un espace : champs et statuts qui conviennent à chaque rôle (D-799 à D-802). Fonctions pures. */
import type { FieldType, MethodDefinition } from '../contracts/method';
import { stateFits } from '../domain/block-check';
import { findWorkflow } from '../domain/method-model';
import { fieldsOfType } from './module-blocks';

/** Un réglage : un champ de certains types, un champ qui désigne un autre type (`target`), ou un statut (`state`). */
export interface BlockField {
  key: string;
  label: string;
  kinds?: readonly FieldType[];
  /** Nom du rôle désigné ; son type est donné par `targets`. */
  target?: string;
  state?: 'open' | 'done';
  optional?: true;
  /** L'application écrit dans ce champ : un champ calculé n'y convient pas. */
  written?: true;
}
export type BlockValues = Record<string, string | undefined>;

export function blockChoices(def: MethodDefinition, typeKey: string, field: BlockField, targets: BlockValues): { key: string; label: string }[] {
  if (field.state) return (findWorkflow(def, typeKey)?.states ?? []).filter((s) => stateFits(s.category, field.state!)).map(({ key, label }) => ({ key, label }));
  const fields = fieldsOfType(def, typeKey, [...(field.kinds ?? [])]);
  return (field.target ? fields.filter((f) => f.refType !== undefined && f.refType === targets[field.target!]) : fields).filter((f) => !f.formula || !(field.target || field.written)).map(({ key, label }) => ({ key, label }));
}

/** Autre type choisi : les réglages qui lui conviennent sont gardés ; un réglage obligatoire prend le premier choix possible. */
export function fitBlock(def: MethodDefinition, typeKey: string, fields: readonly BlockField[], targets: BlockValues, was: BlockValues = {}): BlockValues {
  const out: BlockValues = { typeKey };
  for (const f of fields) {
    const choices = blockChoices(def, typeKey, f, { ...targets, self: typeKey });
    const kept = choices.find((c) => c.key === was[f.key])?.key;
    const value = kept ?? (f.optional ? undefined : choices.find((c) => !Object.values(out).includes(c.key))?.key);
    if (value !== undefined) out[f.key] = value;
  }
  return out;
}
