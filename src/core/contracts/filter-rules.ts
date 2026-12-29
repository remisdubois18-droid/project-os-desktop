/**
 * Conditions d'un filtre sur les informations des éléments (D-920, UC-16) : une présentation, jamais une règle de la méthode. Deux étages au
 * plus : des groupes reliés par « et » ou « ou », et des conditions reliées de même dans chaque groupe. Forme gardée dans un affichage de
 * tableau, une vue de liste et la page « Toutes les tâches ».
 */
import { z } from 'zod';

export const FILTER_GROUPS_MAX = 5;
export const FILTER_RULES_MAX = 15;
export const FILTER_VALUES_MAX = 100;
/** Plus long texte d'une condition. */
export const FILTER_VALUE_LENGTH = 200;

export const RULE_OPS = ['any', 'none', 'contains', 'excludes', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'period', 'empty', 'filled'] as const;
export type RuleOp = (typeof RULE_OPS)[number];
export const RULE_MATCHES = ['all', 'any'] as const;
export type RuleMatch = (typeof RULE_MATCHES)[number];

const text = z.string().max(FILTER_VALUE_LENGTH);
export const FilterRuleSchema = z.strictObject({
  /** Colonne : `title`, `ref`, `state`, `phase`, `#label`, clé de champ, ou colonne calculée. */
  field: z.string().min(1).max(120),
  op: z.enum(RULE_OPS),
  /** Choix cochés, texte cherché, nombre, date ou période, toujours en texte. */
  values: z.array(text).max(FILTER_VALUES_MAX),
  /** Noms de personnes : à part, pour suivre un renommage et partir avec la fiche. */
  people: z.array(text).max(FILTER_VALUES_MAX).optional(),
});
export type FilterRule = z.infer<typeof FilterRuleSchema>;

export const FilterRulesSchema = z.strictObject({
  match: z.enum(RULE_MATCHES),
  groups: z.array(z.strictObject({ match: z.enum(RULE_MATCHES), rules: z.array(FilterRuleSchema).max(FILTER_RULES_MAX) })).max(FILTER_GROUPS_MAX),
});
export type FilterRules = z.infer<typeof FilterRulesSchema>;

/** Filtre gardé sous un nom : les critères de la fenêtre « Filtrer », et ses conditions (D-551, D-921). */
export const StoredFilterSchema = z.strictObject({
  text,
  labelIds: z.array(text).max(200),
  noLabel: z.boolean(),
  people: z.array(text).max(200),
  noPerson: z.boolean(),
  due: z.array(z.string().max(20)).max(10),
  done: z.enum(['all', 'hide', 'only']),
  mine: z.boolean(),
  rules: FilterRulesSchema.optional(),
});
export type StoredFilter = z.infer<typeof StoredFilterSchema>;
