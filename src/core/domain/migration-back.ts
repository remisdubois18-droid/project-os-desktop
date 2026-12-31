/**
 * Revenir à la version d'avant après avoir travaillé (D-1091) : ce que le premier passage avait retiré ou converti est rendu, là où personne
 * n'y a touché depuis. Une valeur changée depuis suit la règle ordinaire d'un passage : elle est gardée si la version d'avant sait la garder.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { jsonEqual } from './canonical';
import { dependentIssues } from './field-rules';
import { isEmpty, normalizeFieldValue } from './fields';
import { findType, findWorkflow } from './method-model';
import { migrateFieldValues, type StateMappings } from './migration';
import { definitionsFor } from './signed-amount';
import { toolFields } from './tool-fields';
import type { FieldDef } from '../contracts/method';

/** Ce qu'un élément (ou la fiche du projet) retrouve. */
export interface GivenBack {
  fields: FieldValues;
  state?: string;
  phase?: string;
  /** Choix qui auraient été rendus, mais ne vont plus avec un choix d'aujourd'hui (D-1424) : annoncés, jamais écrits. */
  aside?: FieldValues;
}

/** Informations (`fields.<clé>`, `state`, `phase`) écrites depuis le premier passage, d'après le Journal : jamais rendues. */
export type Touched = ReadonlySet<string>;
const UNTOUCHED: Touched = new Set();

/**
 * `kept` : valeurs d'avant le premier passage ; `now` : valeurs d'aujourd'hui, lues par la version que le projet quitte. `null` rendu :
 * l'information était vide, et ce que la nouvelle version y a calculé ne reste pas comme une saisie. `aside` reçoit les choix laissés de côté.
 */
export function fieldsGivenBack(leftDefs: readonly FieldDef[], nowDefs: readonly FieldDef[], kept: FieldValues, now: FieldValues, title: string, touched: Touched = UNTOUCHED, aside: FieldValues = {}): FieldValues {
  // Ce que le premier passage avait écrit : la même valeur aujourd'hui veut dire que personne n'y a touché.
  const written = migrateFieldValues([...leftDefs], [...nowDefs], kept, title).values;
  const out: FieldValues = {};
  for (const def of definitionsFor(leftDefs, kept)) {
    if (def.formula) continue;
    const before = kept[def.key];
    const today = now[def.key] ?? null;
    const computedNow = nowDefs.some((d) => d.key === def.key && d.formula);
    if (before === undefined || isEmpty(before)) {
      if (computedNow && !isEmpty(today)) out[def.key] = null;
      continue;
    }
    if (!computedNow && touched.has(`fields.${def.key}`)) continue;
    if (!computedNow && !jsonEqual(today, written[def.key] ?? null)) continue;
    // La même valeur, et le retour la garde telle quelle : rien à rendre. Un texte « 2027-03-04 » devenu une date, lui, reviendrait « 04/03/2027 ».
    if (jsonEqual(today, before) && jsonEqual(migrateFieldValues([...nowDefs], [def], { [def.key]: today }, title).values[def.key] ?? null, before)) continue;
    const { value, issue } = normalizeFieldValue(def, before);
    if (!issue && value !== null) out[def.key] = value;
  }
  return fitting(leftDefs, now, out, aside);
}

/** Un choix rendu qui ne va plus avec celui d'aujourd'hui (la ville d'un autre pays) reste de côté, dans un sens comme dans l'autre. */
function fitting(defs: readonly FieldDef[], now: FieldValues, given: FieldValues, aside: FieldValues): FieldValues {
  const out = { ...given };
  for (;;) {
    const linked = defs.filter((d) => d.optionsFrom && (d.key in out || d.optionsFrom in out));
    const wrong = dependentIssues(defs, { ...now, ...out }, linked.map((d) => d.key)).map((i) => i.path!.replace('fields.', ''));
    const drop = wrong.map((key) => (key in out ? key : defs.find((d) => d.key === key)!.optionsFrom!)).filter((key) => key in out);
    if (drop.length === 0) return out;
    for (const key of drop) {
      if (out[key] !== undefined && !isEmpty(out[key])) aside[key] = out[key];
      delete out[key];
    }
  }
}

export function itemGivenBack(input: {
  left: MethodDefinition;
  now: MethodDefinition;
  item: Pick<Item, 'typeKey' | 'title' | 'fields' | 'state' | 'phase'>;
  kept: { fields: FieldValues; state: string | null; phase?: string | null };
  /** Statuts choisis au premier passage. */
  mappings: StateMappings;
  touched?: Touched | undefined;
}): GivenBack | null {
  const { left, now, item, kept, mappings, touched = UNTOUCHED } = input;
  const [before, today] = [findType(left, item.typeKey), findType(now, item.typeKey)];
  if (!before || !today) return null;
  const aside: FieldValues = {};
  const fields = fieldsGivenBack([...before.fields, ...toolFields(left, item.typeKey)], [...today.fields, ...toolFields(now, item.typeKey)], kept.fields, item.fields, item.title, touched, aside);
  const has = (m: MethodDefinition, state: string | null) => findWorkflow(m, item.typeKey)?.states.some((s) => s.key === state) === true;
  const moved = findWorkflow(now, item.typeKey) ? (mappings[item.typeKey]?.[kept.state ?? ''] ?? null) : null;
  const state = !touched.has('state') && kept.state !== null && has(left, kept.state) && !has(now, kept.state) && item.state === moved ? kept.state : undefined;
  const phase = !touched.has('phase') && kept.phase && !item.phase && left.phases.some((p) => p.key === kept.phase) && !now.phases.some((p) => p.key === kept.phase) ? kept.phase : undefined;
  const unfit = Object.keys(aside).length > 0;
  if (Object.keys(fields).length === 0 && state === undefined && phase === undefined && !unfit) return null;
  return { fields, ...(state !== undefined && { state }), ...(phase !== undefined && { phase }), ...(unfit && { aside }) };
}
