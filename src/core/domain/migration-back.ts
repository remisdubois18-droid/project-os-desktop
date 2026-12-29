/**
 * Revenir à la version d'avant après avoir travaillé (D-1091) : ce que le premier passage avait retiré ou converti est rendu, là où personne
 * n'y a touché depuis. Une valeur changée depuis suit la règle ordinaire d'un passage : elle est gardée si la version d'avant sait la garder.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { jsonEqual } from './canonical';
import { isEmpty, normalizeFieldValue } from './fields';
import { findType, findWorkflow } from './method-model';
import { migrateFieldValues, type StateMappings } from './migration';
import { toolFields } from './tool-fields';
import type { FieldDef } from '../contracts/method';

/** Ce qu'un élément (ou la fiche du projet) retrouve. */
export interface GivenBack {
  fields: FieldValues;
  state?: string;
  phase?: string;
}

/** `kept` : valeurs d'avant le premier passage ; `now` : valeurs d'aujourd'hui, lues par la version que le projet quitte. */
export function fieldsGivenBack(leftDefs: readonly FieldDef[], nowDefs: readonly FieldDef[], kept: FieldValues, now: FieldValues, title: string): FieldValues {
  // Ce que le premier passage avait écrit : la même valeur aujourd'hui veut dire que personne n'y a touché.
  const written = migrateFieldValues([...leftDefs], [...nowDefs], kept, title).values;
  const out: FieldValues = {};
  for (const def of leftDefs) {
    const before = kept[def.key];
    if (def.formula || before === undefined || isEmpty(before)) continue;
    const today = now[def.key] ?? null;
    const computedNow = nowDefs.some((d) => d.key === def.key && d.formula);
    if (jsonEqual(today, before) || (!computedNow && !jsonEqual(today, written[def.key] ?? null))) continue;
    const { value, issue } = normalizeFieldValue(def, before);
    if (!issue && value !== null) out[def.key] = value;
  }
  return out;
}

export function itemGivenBack(input: {
  left: MethodDefinition;
  now: MethodDefinition;
  item: Pick<Item, 'typeKey' | 'title' | 'fields' | 'state' | 'phase'>;
  kept: { fields: FieldValues; state: string | null; phase?: string | null };
  /** Statuts choisis au premier passage. */
  mappings: StateMappings;
}): GivenBack | null {
  const { left, now, item, kept, mappings } = input;
  const [before, today] = [findType(left, item.typeKey), findType(now, item.typeKey)];
  if (!before || !today) return null;
  const fields = fieldsGivenBack([...before.fields, ...toolFields(left, item.typeKey)], [...today.fields, ...toolFields(now, item.typeKey)], kept.fields, item.fields, item.title);
  const has = (m: MethodDefinition, state: string | null) => findWorkflow(m, item.typeKey)?.states.some((s) => s.key === state) === true;
  const moved = findWorkflow(now, item.typeKey) ? (mappings[item.typeKey]?.[kept.state ?? ''] ?? null) : null;
  const state = kept.state !== null && has(left, kept.state) && !has(now, kept.state) && item.state === moved ? kept.state : undefined;
  const phase = kept.phase && !item.phase && left.phases.some((p) => p.key === kept.phase) && !now.phases.some((p) => p.key === kept.phase) ? kept.phase : undefined;
  if (Object.keys(fields).length === 0 && state === undefined && phase === undefined) return null;
  return { fields, ...(state !== undefined && { state }), ...(phase !== undefined && { phase }) };
}
