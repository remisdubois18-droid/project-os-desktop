/**
 * Champs du document demandés à la génération (UC-25, B2) : quels champs montrer, valeurs de départ, contrôle avant envoi.
 * Noyau pur. Une seule règle de validation : celle de `domain/fields.ts` (`normalizeFieldValue`, `missingRequired`) ; le
 * serveur reste l'autorité (`items.create` juge la valeur à la création).
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { FieldDef } from '../contracts/method';
import { missingRequired, normalizeFieldValue, startValue } from '../domain/fields';
import { dependentIssues } from '../domain/field-rules';

/** Phrase sous un champ obligatoire resté vide. */
export const REQUIRED_MESSAGE = 'Ce champ est obligatoire.';

export interface GenerationFieldGroups {
  /** Obligatoires et utilisés par le modèle, dans l'ordre de la méthode. */
  main: FieldDef[];
  /** Tous les autres champs saisissables (section repliée). */
  others: FieldDef[];
}

/** Clés des champs du document que les correspondances d'une version de modèle utilisent (`doc.fields.<clé>`), sans doublon. */
export function usedDocFieldKeys(bindings: readonly { kind: string; source?: string }[]): string[] {
  const keys: string[] = [];
  for (const b of bindings) {
    if (b.kind !== 'scalar' || !b.source) continue;
    const m = /^doc\.fields\.(.+)$/.exec(b.source);
    if (m && !keys.includes(m[1]!)) keys.push(m[1]!);
  }
  return keys;
}

/** Sépare les champs à demander : jamais un champ calculé. */
export function generationFieldGroups(defs: readonly FieldDef[], usedKeys: Iterable<string>): GenerationFieldGroups {
  const used = new Set(usedKeys);
  const typed = defs.filter((d) => !d.formula);
  // Obligatoire sous condition (D-595) : jamais dans le bloc replié, où il manquerait sans se voir.
  const main = (d: FieldDef) => d.required === true || d.requiredWhen !== undefined || used.has(d.key);
  return { main: typed.filter(main), others: typed.filter((d) => !main(d)) };
}

/** Valeurs de départ du formulaire : la valeur par défaut de la définition, rien d'autre. */
export function generationStartValues(defs: readonly FieldDef[]): FieldValues {
  const values: FieldValues = {};
  for (const d of defs) {
    if (d.formula || d.defaultValue === undefined) continue;
    const { value, issue } = normalizeFieldValue(d, startValue(d));
    if (!issue && value !== null) values[d.key] = value;
  }
  return values;
}

/**
 * Contrôle avant envoi : valeurs normalisées (sans champ calculé) et refus par champ. Un champ déjà invalide ne reçoit
 * pas en plus « obligatoire ».
 */
export function checkGenerationValues(defs: readonly FieldDef[], raw: Record<string, FieldValue | undefined>): { values: FieldValues; issues: Issue[] } {
  const values: FieldValues = {};
  const issues: Issue[] = [];
  const typed = defs.filter((d) => !d.formula);
  for (const d of typed) {
    const { value, issue } = normalizeFieldValue(d, raw[d.key]);
    if (issue) issues.push({ path: `fields.${d.key}`, message: issue });
    else if (value !== null) values[d.key] = value;
  }
  const invalid = new Set(issues.map((i) => i.path));
  for (const m of missingRequired(typed, values)) if (!invalid.has(m.path)) issues.push({ path: m.path, message: REQUIRED_MESSAGE });
  issues.push(...dependentIssues(typed, values, typed.map((d) => d.key)));
  return { values, issues };
}

/** Refus du serveur rapportés par clé de champ (`fields.<clé>`) ; les autres chemins sont ignorés ici. */
export function issuesByField(issues: readonly Issue[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues ?? []) {
    const m = /^fields\.(.+)$/.exec(i.path ?? '');
    if (m && !(m[1]! in out)) out[m[1]!] = i.message;
  }
  return out;
}
