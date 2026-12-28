/**
 * Module RAID (BAO-11 ; UC-17, UC-15) — bloc `modules.raid` d'une définition de méthode.
 *
 * Le bloc dit, sans trait nouveau (une méthode qui porte un trait inconnu serait refusée par un poste plus ancien, alors
 * qu'un bloc de module inconnu y est ignoré) :
 * - quels types sont des « problèmes » (`problems`) ;
 * - pour un type de risque déjà configuré dans `modules.risks`, les champs de la revue et du résiduel (`riskReviews`) ;
 * - pour un type de décision, le champ du « pourquoi » (`decisions`).
 * Aucune valeur métier codée : ni périodicité, ni seuil, ni libellé d'une méthode particulière. `reviewEveryDays` ne sert
 * qu'à proposer la prochaine date de revue, toujours modifiable par la personne.
 * D-570 à D-572 : les champs du coût d'un risque sont dans `modules.risks` ; ceux d'une décision (date limite, options étudiées,
 * conséquences, date de revue) sont ici, à côté du « pourquoi ».
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { findWorkflow, TRAIT_LABELS } from '../domain/method-model';
import { resolveRisksConfig } from '../risks/config';

export const RAID_MODULE_ID = 'raid';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const RaidProblemConfigSchema = z.strictObject({ typeKey: keySchema });

/**
 * Registre des hypothèses (audit US-035, FUN-06) : type d'élément tenu pour une hypothèse, et, facultatif, le statut qui dit
 * « invalidée » (le geste « Transformer en risque » n'est proposé que dans ce statut ; absent : proposé sur toute hypothèse).
 */
export const RaidAssumptionConfigSchema = z.strictObject({ typeKey: keySchema, invalidState: keySchema.optional() });

export const RaidRiskReviewConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `date` de la prochaine revue. */
  nextReviewField: keySchema,
  /** Champ `date` de la dernière revue (écrit par « Marquer revu »). */
  lastReviewField: keySchema.optional(),
  /** Champs `enum` du résiduel : mêmes options, dans le même ordre, que la probabilité et l'impact du registre. */
  residualProbabilityField: keySchema.optional(),
  residualImpactField: keySchema.optional(),
  /** Écart proposé (jours du calendrier) pour la prochaine revue ; jamais imposé. */
  reviewEveryDays: z.number().int().min(1).max(3650).optional(),
});

export const RaidDecisionConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ texte du « pourquoi » de la décision. */
  reasonField: keySchema.optional(),
  /** D-572 : date avant laquelle la décision doit être prise ; dépassée, une décision ouverte est « en retard ». */
  /** Ancienne désignation de la date limite : le rôle « échéance » du type la porte (`decisionDue`), lu par tous les écrans. */
  dueField: keySchema.optional(),
  /** D-572 : date à laquelle une décision prise doit être relue. */
  reviewField: keySchema.optional(),
  /** D-572 : champs texte des options étudiées et des conséquences. */
  optionsField: keySchema.optional(),
  consequencesField: keySchema.optional(),
});

export const RaidConfigSchema = z.strictObject({
  problems: z.array(RaidProblemConfigSchema).max(20).optional(),
  assumptions: z.array(RaidAssumptionConfigSchema).max(20).optional(),
  riskReviews: z.array(RaidRiskReviewConfigSchema).max(20).optional(),
  decisions: z.array(RaidDecisionConfigSchema).max(20).optional(),
});

export type RaidProblemConfig = z.infer<typeof RaidProblemConfigSchema>;
export type RaidAssumptionConfig = z.infer<typeof RaidAssumptionConfigSchema>;
export type RaidRiskReviewConfig = z.infer<typeof RaidRiskReviewConfigSchema>;
export type RaidDecisionConfig = z.infer<typeof RaidDecisionConfigSchema>;
export type RaidConfig = z.infer<typeof RaidConfigSchema>;

export interface RaidConfigState {
  /** `null` : bloc absent (`source: 'none'`) ou invalide (voir `issues`). */
  config: RaidConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = 'modules.raid';

function typeOf(def: MethodDefinition, key: string): ObjectTypeDef | undefined {
  return def.objectTypes.find((t) => t.key === key);
}

function fieldOf(type: ObjectTypeDef | undefined, key: string | undefined): FieldDef | undefined {
  return key && type ? type.fields.find((f) => f.key === key) : undefined;
}

/** Vérifie qu'un champ désigné existe et a l'un des genres attendus ; rend le champ s'il convient. */
function checkField(type: ObjectTypeDef, key: string | undefined, kinds: FieldType[], path: string, role: string, issues: Issue[], stored = false): FieldDef | undefined {
  if (!key) return undefined;
  const f = fieldOf(type, key);
  if (!f) {
    issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${type.label} ».` });
    return undefined;
  }
  if (!kinds.includes(f.type)) {
    issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de genre ${kinds.join(' ou ')} (actuellement ${f.type}).` });
    return undefined;
  }
  if (stored && f.formula) {
    issues.push({ path, message: `${role} : le champ « ${f.label} » est calculé par une formule : choisissez un champ saisi.` });
    return undefined;
  }
  return f;
}

/** Deux échelles sont identiques si elles ont les mêmes clés d'options, dans le même ordre (rangs identiques). */
export function sameScale(a: FieldDef | undefined, b: FieldDef | undefined): boolean {
  const ka = (a?.options ?? []).map((o) => o.key);
  const kb = (b?.options ?? []).map((o) => o.key);
  return ka.length === kb.length && ka.every((k, i) => k === kb[i]);
}

function duplicateTypes<T extends { typeKey: string }>(list: readonly T[] | undefined, path: string, what: string, issues: Issue[]): void {
  const seen = new Set<string>();
  (list ?? []).forEach((x, i) => {
    if (seen.has(x.typeKey)) issues.push({ path: `${PREFIX}.${path}.${i}.typeKey`, message: `${what} configuré deux fois : ${x.typeKey}.` });
    seen.add(x.typeKey);
  });
}

/** Cohérence du bloc avec la définition : types existants, traits attendus, champs existants et du bon genre. */
export function crossCheckRaidConfig(config: RaidConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  duplicateTypes(config.problems, 'problems', 'Type de problème', issues);
  duplicateTypes(config.assumptions, 'assumptions', 'Type d’hypothèse', issues);
  duplicateTypes(config.riskReviews, 'riskReviews', 'Revue du type de risque', issues);
  duplicateTypes(config.decisions, 'decisions', 'Type de décision', issues);

  (config.problems ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.problems.${i}.typeKey`;
    const type = typeOf(def, cfg.typeKey);
    if (!type) return void issues.push({ path: p, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    for (const trait of ['risk', 'decision'] as const) {
      if (type.traits.includes(trait)) issues.push({ path: p, message: `Le type « ${type.label} » porte déjà l’usage « ${TRAIT_LABELS[trait]} » : il ne peut pas être aussi un type de problème.` });
    }
  });

  const problemKeys = new Set((config.problems ?? []).map((p) => p.typeKey));
  (config.assumptions ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.assumptions.${i}`;
    const type = typeOf(def, cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    for (const trait of ['risk', 'decision', 'action'] as const) {
      if (type.traits.includes(trait)) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » porte déjà l’usage « ${TRAIT_LABELS[trait]} » : il ne peut pas être aussi un type d’hypothèse.` });
    }
    if (problemKeys.has(cfg.typeKey)) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » est déjà un type de problème : il ne peut pas être aussi un type d’hypothèse.` });
    if (cfg.invalidState) {
      const wf = findWorkflow(def, type.key);
      if (!wf?.states.some((st) => st.key === cfg.invalidState)) {
        issues.push({ path: `${p}.invalidState`, message: `Statut « ${cfg.invalidState} » inconnu dans le suivi du type « ${type.label} ».` });
      }
    }
  });

  const risks = resolveRisksConfig(def).config;
  (config.riskReviews ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.riskReviews.${i}`;
    const type = typeOf(def, cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    const riskCfg = risks?.types.find((t) => t.typeKey === cfg.typeKey);
    if (!riskCfg) {
      issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » n’est pas configuré dans le registre des risques : sa revue ne peut pas être réglée.` });
    }
    checkField(type, cfg.nextReviewField, ['date'], `${p}.nextReviewField`, 'Prochaine revue', issues, true);
    checkField(type, cfg.lastReviewField, ['date'], `${p}.lastReviewField`, 'Dernière revue', issues, true);
    if (cfg.lastReviewField && cfg.lastReviewField === cfg.nextReviewField) {
      issues.push({ path: `${p}.lastReviewField`, message: 'La dernière revue et la prochaine revue doivent être deux champs distincts.' });
    }
    const rp = checkField(type, cfg.residualProbabilityField, ['enum'], `${p}.residualProbabilityField`, 'Probabilité après traitement', issues);
    const ri = checkField(type, cfg.residualImpactField, ['enum'], `${p}.residualImpactField`, 'Impact après traitement', issues);
    if (!!cfg.residualProbabilityField !== !!cfg.residualImpactField) {
      issues.push({ path: `${p}.${cfg.residualProbabilityField ? 'residualImpactField' : 'residualProbabilityField'}`, message: 'La probabilité et l’impact après traitement se règlent ensemble.' });
    }
    if (riskCfg) {
      for (const [res, raw, path, role] of [
        [cfg.residualProbabilityField, riskCfg.probabilityField, 'residualProbabilityField', 'probabilité'],
        [cfg.residualImpactField, riskCfg.impactField, 'residualImpactField', 'impact'],
      ] as const) {
        if (!res) continue;
        if (res === raw) issues.push({ path: `${p}.${path}`, message: `Le champ résiduel de ${role} doit être distinct du champ brut « ${fieldOf(type, raw)?.label ?? raw} ».` });
        else if ((res === cfg.residualProbabilityField ? rp : ri) && !sameScale(fieldOf(type, res), fieldOf(type, raw))) {
          issues.push({
            path: `${p}.${path}`,
            message: `Échelle résiduelle différente de l’échelle brute : « ${fieldOf(type, res)!.label} » doit avoir les mêmes options, dans le même ordre, que « ${fieldOf(type, raw)?.label ?? raw} ».`,
          });
        }
      }
    }
  });

  (config.decisions ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.decisions.${i}`;
    const type = typeOf(def, cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    if (!type.traits.includes('decision')) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit porter l’usage « ${TRAIT_LABELS.decision} ».` });
    checkField(type, cfg.reasonField, ['text', 'longtext'], `${p}.reasonField`, 'Pourquoi', issues);
    checkField(type, cfg.dueField, ['date'], `${p}.dueField`, 'À décider avant le', issues, true);
    checkField(type, cfg.reviewField, ['date'], `${p}.reviewField`, 'À relire le', issues, true);
    checkField(type, cfg.optionsField, ['text', 'longtext'], `${p}.optionsField`, 'Options étudiées', issues);
    checkField(type, cfg.consequencesField, ['text', 'longtext'], `${p}.consequencesField`, 'Conséquences', issues);
  });
  return issues;
}

/** Validation structurelle puis, si une définition est fournie, cohérence croisée. */
export function validateRaidConfig(block: unknown, def?: MethodDefinition): { config: RaidConfig | null; issues: Issue[] } {
  const parsed = RaidConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const issues = def ? crossCheckRaidConfig(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

/** Crochet `validateMethodBlock` du module : la définition est jugée telle qu'elle se déclare (lecteur SM-13). */
export function validateRaidBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateRaidConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateRaidConfig(block, read.definition).issues;
}

/** Configuration effective pour une méthode. */
export function resolveRaidConfig(def: MethodDefinition): RaidConfigState {
  const block = def.modules?.[RAID_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateRaidConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}

export type RaidPart = 'risks' | 'problems' | 'assumptions';

/** Ce que la rubrique RAID affiche sans que la méthode en ait le type : un geste « Ajouter un risque » n'y mènerait à rien (D-812). */
export function missingRaidParts(def: MethodDefinition): RaidPart[] {
  const raid = def.modules?.[RAID_MODULE_ID] as { problems?: unknown; assumptions?: unknown } | undefined;
  return [
    ...(def.objectTypes.some((t) => t.traits.includes('risk')) ? [] : (['risks'] as const)),
    ...(raid?.problems === undefined ? (['problems'] as const) : []),
    ...(raid?.assumptions === undefined ? (['assumptions'] as const) : []),
  ];
}
