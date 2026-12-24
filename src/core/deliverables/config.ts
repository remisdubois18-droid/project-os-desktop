/**
 * Configuration du suivi des livrables : bloc `modules.deliverables` d'une définition de méthode (D-574, UC-09).
 * Le bloc dit, pour un type portant l'usage « livrable », qui valide, où sont écrits les critères, et quels statuts veulent dire
 * « remis, à valider » et « à reprendre ». Sans bloc, le suivi montre les livrables sans geste de remise ni de refus.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldType, type MethodDefinition } from '../contracts/method';
import { findWorkflow, TRAIT_LABELS } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';

export const DELIVERABLES_MODULE_ID = 'deliverables';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const DeliverableTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `person` : qui valide le livrable. */
  acceptorField: keySchema.optional(),
  /** Champ texte : ce que le livrable doit respecter pour être validé. */
  criteriaField: keySchema.optional(),
  /** Statut « remis, à valider ». */
  submittedState: keySchema,
  /** Statut « validé ». */
  acceptedState: keySchema,
  /** Statut où revient un livrable refusé. */
  reworkState: keySchema,
});

export const DeliverablesConfigSchema = z.strictObject({
  types: z.array(DeliverableTypeConfigSchema).min(1, 'Au moins un type de livrable.').max(20),
});

export type DeliverableTypeConfig = z.infer<typeof DeliverableTypeConfigSchema>;
export type DeliverablesConfig = z.infer<typeof DeliverablesConfigSchema>;

export interface DeliverablesConfigState {
  config: DeliverablesConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = 'modules.deliverables';

function crossCheck(config: DeliverablesConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  config.types.forEach((cfg, i) => {
    const p = `${PREFIX}.types.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    if (!type.traits.includes('deliverable')) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit porter l’usage « ${TRAIT_LABELS.deliverable} ».` });
    const checkField = (key: string | undefined, name: string, role: string, kinds: FieldType[]) => {
      if (!key) return;
      const f = type.fields.find((x) => x.key === key);
      if (!f) issues.push({ path: `${p}.${name}`, message: `${role} : champ « ${key} » inconnu dans le type « ${type.label} ».` });
      else if (!kinds.includes(f.type)) issues.push({ path: `${p}.${name}`, message: `${role} : le champ « ${f.label} » doit être de type ${kinds.join(' ou ')} (actuellement ${f.type}).` });
    };
    checkField(cfg.acceptorField, 'acceptorField', 'Qui valide', ['person']);
    checkField(cfg.criteriaField, 'criteriaField', 'Critères de validation', ['text', 'longtext']);
    const states = findWorkflow(def, type.key)?.states ?? [];
    for (const [name, role, categories] of [
      ['submittedState', 'Remis, à valider', ['todo', 'active']],
      ['acceptedState', 'Validé', ['done']],
      ['reworkState', 'À reprendre', ['todo', 'active']],
    ] as const) {
      const state = states.find((s) => s.key === cfg[name]);
      if (!state) issues.push({ path: `${p}.${name}`, message: `${role} : statut « ${cfg[name]} » inconnu dans le suivi du type « ${type.label} ».` });
      else if (!(categories as readonly string[]).includes(state.category)) {
        issues.push({ path: `${p}.${name}`, message: `${role} : le statut « ${state.label} » doit être un statut ${name === 'acceptedState' ? 'terminé' : 'ouvert'}.` });
      }
    }
    if (cfg.submittedState === cfg.reworkState) issues.push({ path: `${p}.reworkState`, message: 'Le statut « à reprendre » doit être différent du statut « remis ».' });
  });
  return issues;
}

/** Validation structurelle, unicité des types et, avec une définition, cohérence croisée. */
export function validateDeliverablesConfig(block: unknown, def?: MethodDefinition): { config: DeliverablesConfig | null; issues: Issue[] } {
  const parsed = DeliverablesConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const issues: Issue[] = [];
  const seen = new Set<string>();
  parsed.data.types.forEach((t, i) => {
    if (seen.has(t.typeKey)) issues.push({ path: `${PREFIX}.types.${i}.typeKey`, message: `Type de livrable réglé deux fois : ${t.typeKey}.` });
    seen.add(t.typeKey);
  });
  if (def) issues.push(...crossCheck(parsed.data, def));
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

/** Variante du module : la définition fournie est d'abord lue telle qu'elle se déclare. */
export function validateDeliverablesBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateDeliverablesConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateDeliverablesConfig(block, read.definition).issues;
}

/** Configuration effective pour une méthode. */
export function resolveDeliverablesConfig(def: MethodDefinition): DeliverablesConfigState {
  const block = def.modules?.[DELIVERABLES_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateDeliverablesConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
