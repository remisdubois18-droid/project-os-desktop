/**
 * Configuration du module Finance : bloc `modules.finance` d'une définition de méthode (UC-18).
 * Deux parties facultatives : `budget` (lignes budgétaires de trait `cost`) et `workload` (charge des objets).
 * Sans bloc, le module est « non configuré » pour la méthode ; un bloc invalide est signalé avec ses problèmes.
 */
import { z } from 'zod';
import { BUDGET_LINE_TOOL_FIELDS, WORKLOAD_PERIODS, type FinanceConfig, type FinanceConfigState } from '../contracts/api/finance';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { TRAIT_LABELS } from '../domain/method-model';

export const FINANCE_MODULE_ID = 'finance';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const BudgetTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  plannedField: keySchema.optional(),
  committedField: keySchema.optional(),
  actualField: keySchema.optional(),
  categoryField: keySchema.optional(),
  // BAO-8 : date de la ligne (année de la prévision) et nature (champ liste), facultatives.
  dateField: keySchema.optional(),
  natureField: keySchema.optional(),
  // BAO-8, étape 4 (D-269, D-270) : montant du devis, coût final estimé saisi, coût et cause du dépassement, facultatifs.
  quoteAmountField: keySchema.optional(),
  forecastField: keySchema.optional(),
  // Anciennes, lues en repli (D-271) : tolérées même orphelines (champ absent, mauvais type, type qui ne suit plus commandé et payé).
  overrunCostField: keySchema.optional(),
  overrunCauseField: keySchema.optional(),
  // BAO-8, relance 1 de 4a (D-271) : « Cause du dépassement obligatoire » ; absente : facultative.
  overrunCauseRequired: z.boolean().optional(),
  // BAO-8, sous-étape 4c-1 (D-269, D-270) : fin de la ligne (champ `date`) et répartition prévue (champ `text`), facultatives.
  endDateField: keySchema.optional(),
  plannedSplitField: keySchema.optional(),
});

export const BudgetConfigSchema = z.strictObject({
  types: z.array(BudgetTypeConfigSchema).min(1, 'Au moins un type de ligne budgétaire.').max(20),
  currency: z.string().trim().min(1).max(8).optional(),
  /** Part du prévu (0 < ratio ≤ 1) : au-delà de 1, le dépassement déclenche déjà une alerte, un seuil n'aurait aucun effet. */
  warningRatio: z
    .number()
    .gt(0, 'Le seuil d’alerte est une part du prévu, comprise entre 0 et 1 (ex. 0,9 pour 90 %).')
    .max(1, 'Le seuil d’alerte est une part du prévu, comprise entre 0 et 1 (ex. 0,9 pour 90 %).')
    .optional(),
  envelopeField: keySchema.optional(),
});

export const WorkloadTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  loadField: keySchema,
  resourceField: keySchema.optional(),
  startField: keySchema.optional(),
  endField: keySchema.optional(),
});

export const WorkloadConfigSchema = z.strictObject({
  types: z.array(WorkloadTypeConfigSchema).min(1, 'Au moins un type d’élément portant une charge.').max(20),
  period: z.enum(WORKLOAD_PERIODS),
  unit: z.string().trim().min(1, 'Unité de charge obligatoire.').max(20),
  includeDone: z.boolean().optional(),
});

export const FinanceConfigSchema = z
  .strictObject({ budget: BudgetConfigSchema.optional(), workload: WorkloadConfigSchema.optional() })
  .refine((c) => c.budget !== undefined || c.workload !== undefined, { message: 'Le bloc doit configurer le budget, la charge, ou les deux.' });

const PREFIX = 'modules.finance';

function fieldIn(type: ObjectTypeDef, key: string | undefined): FieldDef | undefined {
  return key ? type.fields.find((f) => f.key === key) : undefined;
}

function check(type: ObjectTypeDef, key: string | undefined, types: FieldType[], path: string, role: string, issues: Issue[]): void {
  if (!key) return;
  const f = fieldIn(type, key);
  if (!f) issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${type.label} ».` });
  else if (!types.includes(f.type)) issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type ${types.join(' ou ')} (actuellement ${f.type}).` });
}

export function crossCheckFinanceConfig(config: FinanceConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  config.budget?.types.forEach((cfg, i) => {
    const p = `${PREFIX}.budget.types.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    if (!type.traits.includes('cost')) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit porter l’usage « ${TRAIT_LABELS.cost} ».` });
    check(type, cfg.plannedField, ['number'], `${p}.plannedField`, 'Montant prévu', issues);
    check(type, cfg.committedField, ['number'], `${p}.committedField`, 'Montant commandé', issues);
    check(type, cfg.actualField, ['number'], `${p}.actualField`, 'Montant payé', issues);
    check(type, cfg.categoryField, ['enum'], `${p}.categoryField`, 'Catégorie', issues);
    check(type, cfg.dateField, ['date'], `${p}.dateField`, 'Date de la ligne', issues); // BAO-8
    check(type, cfg.natureField, ['enum'], `${p}.natureField`, 'Nature', issues); // BAO-8
    // BAO-8, étape 4 : montant du devis et coût final estimé saisi.
    check(type, cfg.quoteAmountField, ['number'], `${p}.quoteAmountField`, 'Montant du devis', issues);
    check(type, cfg.forecastField, ['number'], `${p}.forecastField`, 'Coût final estimé saisi', issues);
    // BAO-8, sous-étape 4c-1 : fin de la ligne et répartition prévue.
    check(type, cfg.endDateField, ['date'], `${p}.endDateField`, 'Fin de la ligne', issues);
    check(type, cfg.plannedSplitField, ['text'], `${p}.plannedSplitField`, 'Répartition prévue', issues);
    // Relance 1 de 4a (D-271) : `overrunCostField` et `overrunCauseField` (anciennes) ne sont plus contrôlées, une clé orpheline
    // est tolérée et ignorée ; un champ de la méthode ne peut pas porter une clé réservée aux données de l'outil.
    const reserved = new Set<string>(Object.values(BUDGET_LINE_TOOL_FIELDS));
    type.fields.forEach((f) => {
      if (reserved.has(f.key)) {
        issues.push({ path: `${p}.typeKey`, message: `Le champ « ${f.label} » du type « ${type.label} » porte la clé « ${f.key} », réservée aux données de l’outil (dépassement du budget) : renommez ce champ.` });
      }
    });
  });
  const envelope = config.budget?.envelopeField;
  if (envelope) {
    const f = def.projectFields.find((x) => x.key === envelope);
    if (!f) issues.push({ path: `${PREFIX}.budget.envelopeField`, message: `Enveloppe : champ de projet « ${envelope} » inconnu.` });
    else if (f.type !== 'number') issues.push({ path: `${PREFIX}.budget.envelopeField`, message: `Enveloppe : le champ « ${f.label} » doit être de type number.` });
  }
  config.workload?.types.forEach((cfg, i) => {
    const p = `${PREFIX}.workload.types.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    check(type, cfg.loadField, ['number'], `${p}.loadField`, 'Charge', issues);
    const resource = cfg.resourceField ?? type.roles?.assignee;
    if (!resource) issues.push({ path: `${p}.resourceField`, message: `Ressource : le type « ${type.label} » n’a ni champ désigné ni responsable (rôle « assignee »).` });
    else check(type, resource, ['person', 'text'], `${p}.resourceField`, 'Ressource', issues);
    check(type, cfg.startField ?? type.roles?.start, ['date'], `${p}.startField`, 'Début', issues);
    check(type, cfg.endField ?? type.roles?.due, ['date'], `${p}.endField`, 'Fin', issues);
    if (!(cfg.startField ?? type.roles?.start) && !(cfg.endField ?? type.roles?.due)) {
      issues.push({ path: `${p}.endField`, message: `Période : le type « ${type.label} » n’a aucune date (début ou fin) pour répartir la charge.` });
    }
  });
  return issues;
}

export function validateFinanceConfig(block: unknown, def?: MethodDefinition): { config: FinanceConfig | null; issues: Issue[] } {
  const parsed = FinanceConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data as FinanceConfig;
  const issues: Issue[] = [];
  const dup = (keys: string[], path: string, what: string) => {
    const seen = new Set<string>();
    keys.forEach((k, i) => {
      if (seen.has(k)) issues.push({ path: `${path}.${i}.typeKey`, message: `${what} configuré deux fois : ${k}.` });
      seen.add(k);
    });
  };
  if (config.budget) {
    dup(config.budget.types.map((t) => t.typeKey), `${PREFIX}.budget.types`, 'Type budgétaire');
    config.budget.types.forEach((t, i) => {
      if (!t.plannedField && !t.committedField && !t.actualField) {
        issues.push({ path: `${PREFIX}.budget.types.${i}`, message: `Le type « ${t.typeKey} » doit désigner au moins un montant (prévu, commandé ou payé).` });
      }
    });
  }
  if (config.workload) dup(config.workload.types.map((t) => t.typeKey), `${PREFIX}.workload.types`, 'Type de charge');
  if (def) issues.push(...crossCheckFinanceConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

export function validateFinanceBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateFinanceConfig(block).issues;
  // Lecteur (SM-13) : la définition est jugée telle qu'elle se déclare (format 1 ou 2).
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateFinanceConfig(block, read.definition).issues;
}

export function resolveFinanceConfig(def: MethodDefinition): FinanceConfigState {
  const block = def.modules?.[FINANCE_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateFinanceConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
