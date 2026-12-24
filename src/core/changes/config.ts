/**
 * Configuration du module Changements : bloc `modules.changes` d'une définition de méthode (BAO-15, UC-19).
 * Le bloc dit, pour chaque type de demande de changement (trait `change`), quel champ porte l'impact sur le délai
 * (en jours de travail, proposition prudente de la question 5 de la fiche) et quel champ porte l'impact sur le coût.
 * Aucune clé, aucun seuil ni libellé d'une méthode particulière : sans bloc, les impacts sont « non réglés » et les
 * demandes restent listées.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldType, type MethodDefinition } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { TRAIT_LABELS } from '../domain/method-model';

export const CHANGES_MODULE_ID = 'changes';

/** Réglage d'un type de demande de changement. */
export interface ChangeTypeConfig {
  typeKey: string;
  /** Champ `number` : impact sur le délai, en jours de travail. */
  delayField?: string | undefined;
  /** Champ `number` : impact sur le coût, dans la devise du budget. */
  costField?: string | undefined;
  /** D-573 : champ `enum` de l'urgence, de la plus faible à la plus forte. */
  urgencyField?: string | undefined;
  /** D-573 : champ `date` avant laquelle une réponse est attendue. */
  dueField?: string | undefined;
  /** D-573 : champ `person` de qui décide. */
  deciderField?: string | undefined;
}

export interface ChangesConfig {
  types: ChangeTypeConfig[];
  // Le type de ligne du report au budget (étape 4) n'est pas dans ce bloc : il vient de la configuration du budget
  // (`modules.finance.budget.types`, types qui désignent un prévu), lue à l'écran par `features/changes/report-budget.ts`.
}

export interface ChangesConfigState {
  config: ChangesConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const ChangeTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  delayField: keySchema.optional(),
  costField: keySchema.optional(),
  urgencyField: keySchema.optional(),
  dueField: keySchema.optional(),
  deciderField: keySchema.optional(),
});

export const ChangesConfigSchema = z.strictObject({
  types: z.array(ChangeTypeConfigSchema).min(1, 'Au moins un type de demande de changement.').max(20),
});

const PREFIX = 'modules.changes';

/** Cohérence du bloc avec une définition : types de trait `change`, champs existants de type nombre. */
export function crossCheckChangesConfig(config: ChangesConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  config.types.forEach((cfg, i) => {
    const p = `${PREFIX}.types.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) {
      issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
      return;
    }
    if (!type.traits.includes('change')) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit porter l’usage « ${TRAIT_LABELS.change} ».` });
    const check = (key: string | undefined, path: string, role: string, kind: FieldType = 'number') => {
      if (!key) return;
      const f = type.fields.find((x) => x.key === key);
      if (!f) issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${type.label} ».` });
      else if (f.type !== kind) issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type ${kind} (actuellement ${f.type}).` });
    };
    check(cfg.delayField, `${p}.delayField`, 'Impact sur le délai');
    check(cfg.costField, `${p}.costField`, 'Impact sur le coût');
    check(cfg.urgencyField, `${p}.urgencyField`, 'Urgence', 'enum');
    check(cfg.dueField, `${p}.dueField`, 'Réponse attendue avant le', 'date');
    check(cfg.deciderField, `${p}.deciderField`, 'Qui décide', 'person');
  });
  return issues;
}

/** Validation structurelle, unicité des types et, si une définition est fournie, cohérence croisée. */
export function validateChangesConfig(block: unknown, def?: MethodDefinition): { config: ChangesConfig | null; issues: Issue[] } {
  const parsed = ChangesConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data as ChangesConfig;
  const issues: Issue[] = [];
  const seen = new Set<string>();
  config.types.forEach((t, i) => {
    if (seen.has(t.typeKey)) issues.push({ path: `${PREFIX}.types.${i}.typeKey`, message: `Type de demande de changement réglé deux fois : ${t.typeKey}.` });
    seen.add(t.typeKey);
  });
  if (def) issues.push(...crossCheckChangesConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

/** Variante du module : la définition fournie est d'abord lue telle qu'elle se déclare. */
export function validateChangesBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateChangesConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateChangesConfig(block, read.definition).issues;
}

/** Configuration effective pour une méthode. */
export function resolveChangesConfig(def: MethodDefinition): ChangesConfigState {
  const block = def.modules?.[CHANGES_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateChangesConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
