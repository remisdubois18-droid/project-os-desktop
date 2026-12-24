/**
 * Champs sous condition et listes dépendantes (D-595). Fonctions pures, lues par la partie locale (autorité) et par les écrans :
 * une seule règle dit quel champ est demandé, lequel est obligatoire et quelles options sont proposées.
 *
 * Une valeur déjà saisie n'est jamais effacée ni cachée parce qu'une condition devient fausse : le champ rempli reste montré, sans
 * être exigé. Il suffit de le vider pour qu'il disparaisse. Un champ calculé, lui, suit seulement sa condition.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { Condition, FieldDef, OptionDef } from '../contracts/method';
import { evaluateCondition } from './conditions';
import { isEmpty } from './empty';

/** Ce que les conditions peuvent lire en plus des champs. */
export interface FieldContext {
  title?: string;
  state?: string | null;
}

const holds = (c: Condition, defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext): boolean =>
  evaluateCondition(c, { title: ctx.title ?? '', state: ctx.state ?? null, fields: values }, { fields: [...defs] }).ok;

/** Le champ est-il demandé dans la situation du moment ? */
export function isAsked(def: FieldDef, defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext = {}): boolean {
  return !def.visibleWhen || holds(def.visibleWhen, defs, values, ctx);
}

/** Le champ est-il montré ? Demandé, ou déjà rempli. */
export function isShown(def: FieldDef, defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext = {}): boolean {
  if (isAsked(def, defs, values, ctx)) return true;
  const value = values[def.key];
  return !def.formula && !isEmpty(value) && value !== false;
}

/** Le champ est-il obligatoire dans la situation du moment ? */
export function isRequiredNow(def: FieldDef, defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext = {}): boolean {
  if (!def.required && !(def.requiredWhen && holds(def.requiredWhen, defs, values, ctx))) return false;
  return isAsked(def, defs, values, ctx);
}

/** Champs à montrer dans un formulaire, dans l'ordre, `required` réglé sur la situation du moment. */
export function shownFields(defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext = {}): FieldDef[] {
  return defs
    .filter((d) => isShown(d, defs, values, ctx))
    .map((d) => {
      const required = isRequiredNow(d, defs, values, ctx);
      return required === (d.required === true) ? d : { ...d, required };
    });
}

/** Champs obligatoires non renseignés. */
export function missingRequired(defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext = {}): Issue[] {
  return defs
    .filter((d) => isEmpty(values[d.key]) && isRequiredNow(d, defs, values, ctx))
    .map((d) => ({ path: `fields.${d.key}`, message: `Le champ « ${d.label} » est obligatoire.` }));
}

/* ------------------------------------------------------------------------------------------------ Listes dépendantes */

const picked = (value: FieldValue | undefined): string[] => (Array.isArray(value) ? value : typeof value === 'string' && value !== '' ? [value] : []);

/** L'option convient-elle au choix fait dans le champ dont elle dépend ? */
function fits(def: FieldDef, option: OptionDef, values: FieldValues): boolean {
  if (!def.optionsFrom || !option.parents) return true;
  const parent = values[def.optionsFrom];
  return typeof parent === 'string' && option.parents.includes(parent);
}

/** Options à proposer : ni retirées, ni sans rapport avec le choix d'avant ; celles déjà choisies restent toujours là. */
export function offeredOptions(def: FieldDef, values: FieldValues): OptionDef[] {
  const current = picked(values[def.key]);
  return (def.options ?? []).filter((o) => current.includes(o.key) || (!o.retired && fits(def, o, values)));
}

/** Définition à donner à la saisie : seulement les options à proposer. */
export function withOfferedOptions(def: FieldDef, values: FieldValues): FieldDef {
  if (!def.optionsFrom && !def.options?.some((o) => o.retired)) return def;
  return { ...def, options: offeredOptions(def, values) };
}

/**
 * Retire les choix devenus sans rapport avec le champ dont ils dépendent, quand ce champ vient de changer. `touched` : champs que
 * la personne a saisis dans le même geste, laissés tels quels (`dependentIssues` les juge). De proche en proche.
 */
export function clearDependents(defs: readonly FieldDef[], before: FieldValues, values: FieldValues, touched: ReadonlySet<string>): FieldValues {
  let out = values;
  const changed = new Set([...touched].filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(values[k] ?? null)));
  for (let again = changed.size > 0; again; ) {
    again = false;
    for (const def of defs) {
      if (!def.optionsFrom || !changed.has(def.optionsFrom) || touched.has(def.key) || changed.has(def.key)) continue;
      const current = picked(out[def.key]);
      const kept = current.filter((k) => fits(def, def.options?.find((o) => o.key === k) ?? { key: k, label: k }, out));
      if (kept.length === current.length) continue;
      out = { ...out };
      if (kept.length === 0) delete out[def.key];
      else out[def.key] = kept;
      changed.add(def.key);
      again = true;
    }
  }
  return out;
}

/** Valeurs d'un formulaire après la saisie d'un champ : les listes qui en dépendent perdent leurs choix sans rapport. */
export function changeField(defs: readonly FieldDef[], values: FieldValues, key: string, value: FieldValue): FieldValues {
  return clearDependents(defs, values, { ...values, [key]: value }, new Set([key]));
}

/** Choix saisis qui ne conviennent pas au champ dont ils dépendent ; ceux d'avant, non touchés, ne bloquent rien. */
export function dependentIssues(defs: readonly FieldDef[], values: FieldValues, touched: Iterable<string>): Issue[] {
  const keys = new Set(touched);
  return defs.flatMap((def) => {
    if (!def.optionsFrom || !keys.has(def.key)) return [];
    const parent = defs.find((d) => d.key === def.optionsFrom);
    const wrong = picked(values[def.key])
      .map((k) => def.options?.find((o) => o.key === k))
      .filter((o): o is OptionDef => !!o && !fits(def, o, values));
    if (wrong.length === 0 || !parent) return [];
    const chosen = parent.options?.find((o) => o.key === values[parent.key])?.label;
    return [{ path: `fields.${def.key}`, message: `« ${wrong[0]!.label} » ne va pas avec ${chosen ? `« ${chosen} »` : `un champ « ${parent.label} » vide`}.` }];
  });
}
