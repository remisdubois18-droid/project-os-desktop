/**
 * Configuration du module Risques : bloc `modules.risks` d'une définition de méthode (UC-17).
 * Sans bloc, le module est « non configuré » pour la méthode (aucun comportement implicite) ; un bloc invalide
 * est signalé avec ses problèmes, sans empêcher de travailler sur les objets eux-mêmes.
 */
import { z } from 'zod';
import type { RiskTypeConfig, RisksConfig, RisksConfigState } from '../contracts/api/risks';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { TRAIT_LABELS } from '../domain/method-model';

export const RISKS_MODULE_ID = 'risks';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');
const labelSchema = z.string().trim().min(1, 'Libellé obligatoire.').max(120);

export const RiskLevelConfigSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  min: z.number().finite(),
  color: z.string().max(32).optional(),
});

export const RiskTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  probabilityField: keySchema,
  impactField: keySchema,
  scoreField: keySchema.optional(),
  treatmentFields: z.array(keySchema).max(20).optional(),
  ownerField: keySchema.optional(),
  natureField: keySchema.optional(),
  opportunityOption: keySchema.optional(),
  categoryField: keySchema.optional(),
  probabilityPercents: z.record(keySchema, z.number().min(0, 'La chance est un pourcentage, de 0 à 100.').max(100, 'La chance est un pourcentage, de 0 à 100.')).optional(),
  costField: keySchema.optional(),
  delayField: keySchema.optional(),
  residualCostField: keySchema.optional(),
  treatmentCostField: keySchema.optional(),
  proximityField: keySchema.optional(),
});

export const RisksConfigSchema = z.strictObject({
  types: z.array(RiskTypeConfigSchema).min(1, 'Au moins un type de risque.').max(20),
  levels: z.array(RiskLevelConfigSchema).min(1, 'Au moins un niveau de criticité.').max(10),
});

const PREFIX = 'modules.risks';

function fieldOf(def: MethodDefinition, typeKey: string, key: string | undefined): FieldDef | undefined {
  return key ? def.objectTypes.find((t) => t.key === typeKey)?.fields.find((f) => f.key === key) : undefined;
}

/** Vérifie qu'un champ désigné existe et a l'un des types attendus. */
function checkField(
  def: MethodDefinition,
  cfg: RiskTypeConfig,
  key: string | undefined,
  types: FieldType[],
  path: string,
  role: string,
  issues: Issue[],
): void {
  if (!key) return;
  const f = fieldOf(def, cfg.typeKey, key);
  if (!f) issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${cfg.typeKey} ».` });
  else if (!types.includes(f.type)) issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type ${types.join(' ou ')} (actuellement ${f.type}).` });
}

/** Cohérence du bloc avec une définition de méthode : types de trait `risk`, champs existants et bien typés. */
export function crossCheckRisksConfig(config: RisksConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  config.types.forEach((cfg, i) => {
    const p = `${PREFIX}.types.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) {
      issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
      return;
    }
    if (!type.traits.includes('risk')) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit porter l’usage « ${TRAIT_LABELS.risk} ».` });
    checkField(def, cfg, cfg.probabilityField, ['enum'], `${p}.probabilityField`, 'Probabilité', issues);
    checkField(def, cfg, cfg.impactField, ['enum'], `${p}.impactField`, 'Impact', issues);
    checkField(def, cfg, cfg.scoreField, ['number'], `${p}.scoreField`, 'Criticité', issues);
    checkField(def, cfg, cfg.ownerField, ['person', 'text'], `${p}.ownerField`, 'Propriétaire', issues);
    checkField(def, cfg, cfg.natureField, ['enum'], `${p}.natureField`, 'Menace ou opportunité', issues);
    checkField(def, cfg, cfg.categoryField, ['enum'], `${p}.categoryField`, 'Famille', issues);
    checkField(def, cfg, cfg.costField, ['number'], `${p}.costField`, 'Coût si le risque arrive', issues);
    checkField(def, cfg, cfg.delayField, ['number'], `${p}.delayField`, 'Délai si le risque arrive', issues);
    checkField(def, cfg, cfg.residualCostField, ['number'], `${p}.residualCostField`, 'Coût après traitement', issues);
    checkField(def, cfg, cfg.treatmentCostField, ['number'], `${p}.treatmentCostField`, 'Coût du traitement', issues);
    checkField(def, cfg, cfg.proximityField, ['date'], `${p}.proximityField`, 'Date probable', issues);
    if (!!cfg.natureField !== !!cfg.opportunityOption) {
      issues.push({ path: `${p}.${cfg.natureField ? 'opportunityOption' : 'natureField'}`, message: 'Le champ « menace ou opportunité » et son option « opportunité » se règlent ensemble.' });
    } else if (cfg.opportunityOption) {
      const nature = fieldOf(def, cfg.typeKey, cfg.natureField);
      if (nature?.type === 'enum' && !nature.options?.some((o) => o.key === cfg.opportunityOption)) {
        issues.push({ path: `${p}.opportunityOption`, message: `Option « ${cfg.opportunityOption} » inconnue dans le champ « ${nature.label} ».` });
      }
    }
    const scaleKeys = fieldOf(def, cfg.typeKey, cfg.probabilityField)?.options?.map((o) => o.key) ?? [];
    for (const k of Object.keys(cfg.probabilityPercents ?? {})) {
      if (!scaleKeys.includes(k)) issues.push({ path: `${p}.probabilityPercents.${k}`, message: `Chance chiffrée : option de probabilité « ${k} » inconnue.` });
    }
    (cfg.treatmentFields ?? []).forEach((k, j) => {
      if (!fieldOf(def, cfg.typeKey, k)) issues.push({ path: `${p}.treatmentFields.${j}`, message: `Traitement : champ « ${k} » inconnu dans le type « ${type.label} ».` });
    });
  });
  return issues;
}

/** Validation structurelle, unicité, ordre des seuils et, si une définition est fournie, cohérence croisée. */
export function validateRisksConfig(block: unknown, def?: MethodDefinition): { config: RisksConfig | null; issues: Issue[] } {
  const parsed = RisksConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data as RisksConfig;
  const issues: Issue[] = [];
  const types = new Set<string>();
  config.types.forEach((t, i) => {
    if (types.has(t.typeKey)) issues.push({ path: `${PREFIX}.types.${i}.typeKey`, message: `Type de risque configuré deux fois : ${t.typeKey}.` });
    types.add(t.typeKey);
    if (t.probabilityField === t.impactField) {
      issues.push({ path: `${PREFIX}.types.${i}.impactField`, message: 'La probabilité et l’impact doivent être deux champs distincts.' });
    }
  });
  const levels = new Set<string>();
  config.levels.forEach((l, i) => {
    if (levels.has(l.key)) issues.push({ path: `${PREFIX}.levels.${i}.key`, message: `Niveau en double : ${l.key}.` });
    levels.add(l.key);
    const prev = config.levels[i - 1];
    if (prev && l.min <= prev.min) {
      issues.push({ path: `${PREFIX}.levels.${i}.min`, message: `Les seuils doivent être strictement croissants (« ${l.label} » : ${l.min} ≤ ${prev.min}).` });
    }
  });
  if (def) issues.push(...crossCheckRisksConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

/** Variante pour l'API : la définition fournie est d'abord validée structurellement. */
export function validateRisksBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateRisksConfig(block).issues;
  // Lecteur (SM-13) : la définition est jugée telle qu'elle se déclare (format 1 ou 2).
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateRisksConfig(block, read.definition).issues;
}

/** Configuration effective pour une méthode. */
export function resolveRisksConfig(def: MethodDefinition): RisksConfigState {
  const block = def.modules?.[RISKS_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateRisksConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
