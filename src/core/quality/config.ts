/**
 * Configuration du module Recette et qualité : bloc `modules.quality` d'une définition de méthode (chantier BAO-14 ; UC-16,
 * UC-11 en partie, UC-20 en partie). Modèle : `modules.risks` et `modules.finance` (lecture ouverte, contrôle strict, problèmes
 * rendus comme des données avec un chemin `modules.quality.…`).
 *
 * Aucune règle d'une méthode n'est codée ici : la méthode DÉCLARE quels types jouent les rôles (exigence, cas de test,
 * campagne, exécution, anomalie, réserve), quels champs `reference` les relient et quelles clés d'état valent « réussi » ou
 * « en échec ». « Ouvert », « levé », « annulé » se lisent par la catégorie d'état (`stateCategory`), jamais par une clé.
 * Aucun nom de type ni clé d'état n'apparaît dans ce fichier. Chaque partie est facultative ; sans bloc, le module est « non
 * configuré » pour la méthode. Types du bloc sans contrat d'API (fiche BAO-14) : ils vivent ici.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { findWorkflow } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';

export const QUALITY_MODULE_ID = 'quality';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');
const statesSchema = z.array(keySchema).max(20);

export const QualityRequirementsSchema = z.strictObject({ typeKey: keySchema });

export const QualityTestsSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `reference` du cas de test vers le type des exigences. */
  requirementField: keySchema.optional(),
  /** Clés d'état du cas de test qui valent « réussi » (au moins une). */
  passedStates: statesSchema.min(1, 'Au moins un état « réussi ».'),
  /** Clés d'état du cas de test qui valent « en échec » (peut être vide). */
  failedStates: statesSchema,
});

export const QualityCampaignsSchema = z.strictObject({ typeKey: keySchema });

export const QualityExecutionsSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `reference` de l'exécution vers le type des cas de test. */
  testField: keySchema,
  /** Champ `reference` de l'exécution vers le type des campagnes. */
  campaignField: keySchema,
  passedStates: statesSchema.min(1, 'Au moins un état « réussi ».'),
  failedStates: statesSchema,
});

export const QualityAnomaliesSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `reference` de l'anomalie vers le cas de test ou vers l'exécution. */
  linkField: keySchema,
  /** Champ de gravité (liste d'options). */
  severityField: keySchema.optional(),
});

export const QualityReservesSchema = z.strictObject({
  typeKey: keySchema,
  /** Champ `reference` facultatif de la réserve vers la campagne. */
  campaignField: keySchema.optional(),
});

export const QualityConfigSchema = z
  .strictObject({
    requirements: QualityRequirementsSchema.optional(),
    tests: QualityTestsSchema.optional(),
    campaigns: QualityCampaignsSchema.optional(),
    executions: QualityExecutionsSchema.optional(),
    anomalies: QualityAnomaliesSchema.optional(),
    reserves: QualityReservesSchema.optional(),
  })
  .refine((c) => Object.values(c).some((v) => v !== undefined), { message: 'Le bloc doit déclarer au moins un rôle (exigences, cas de test, campagnes, exécutions, anomalies ou réserves).' });

export type QualityConfig = z.infer<typeof QualityConfigSchema>;
export type QualityRole = keyof QualityConfig;
export const QUALITY_ROLES: readonly QualityRole[] = ['requirements', 'tests', 'campaigns', 'executions', 'anomalies', 'reserves'];

/** Libellés des rôles, pour les messages et l'écran. */
export const QUALITY_ROLE_LABELS: Record<QualityRole, string> = {
  requirements: 'Exigences',
  tests: 'Cas de test',
  campaigns: 'Campagnes',
  executions: 'Exécutions',
  anomalies: 'Anomalies',
  reserves: 'Réserves',
};

/** Configuration effective d'une méthode : `none` = aucun bloc (module non configuré) ; bloc invalide = `config: null` avec problèmes. */
export interface QualityConfigState {
  config: QualityConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = 'modules.quality';

function typeOf(def: MethodDefinition, key: string): ObjectTypeDef | undefined {
  return def.objectTypes.find((t) => t.key === key);
}

/** Champ `reference` vers l'un des types attendus ; sinon un problème au chemin donné. */
function checkReference(type: ObjectTypeDef, fieldKey: string | undefined, targets: readonly string[], path: string, role: string, issues: Issue[]): void {
  if (!fieldKey) return;
  const f: FieldDef | undefined = type.fields.find((x) => x.key === fieldKey);
  if (!f) return void issues.push({ path, message: `${role} : champ « ${fieldKey} » inconnu dans le type « ${type.label} ».` });
  if (f.type !== 'reference') return void issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type reference (actuellement ${f.type}).` });
  if (targets.length > 0 && (!f.refType || !targets.includes(f.refType))) {
    issues.push({ path, message: `${role} : le champ « ${f.label} » doit désigner le type ${targets.map((t) => `« ${t} »`).join(' ou ')} (actuellement ${f.refType ? `« ${f.refType} »` : 'aucun'}).` });
  }
}

/** États « réussi » et « en échec » : le type a des statuts, chaque clé y existe, sans doublon ni recouvrement. */
function checkStates(def: MethodDefinition, type: ObjectTypeDef, passed: string[], failed: string[], path: string, issues: Issue[]): void {
  const wf = findWorkflow(def, type.key);
  if (!wf) return void issues.push({ path: `${path}.typeKey`, message: `Le type « ${type.label} » n’a pas de statuts : les états « réussi » et « en échec » ne peuvent pas y être lus.` });
  const known = new Set(wf.states.map((s) => s.key));
  const seen = new Set<string>();
  const each = (list: string[], which: 'passedStates' | 'failedStates') =>
    list.forEach((k, i) => {
      if (!known.has(k)) issues.push({ path: `${path}.${which}.${i}`, message: `État « ${k} » inconnu dans les statuts « ${wf.label} ».` });
      else if (seen.has(k)) issues.push({ path: `${path}.${which}.${i}`, message: `L’état « ${k} » est cité deux fois (un état est réussi ou en échec, pas les deux).` });
      seen.add(k);
    });
  each(passed, 'passedStates');
  each(failed, 'failedStates');
}

/** Cohérence du bloc avec une définition de méthode. */
export function crossCheckQualityConfig(config: QualityConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const types: Partial<Record<QualityRole, ObjectTypeDef>> = {};
  const used = new Map<string, QualityRole>();
  for (const role of QUALITY_ROLES) {
    const part = config[role];
    if (!part) continue;
    const path = `${PREFIX}.${role}.typeKey`;
    const type = typeOf(def, part.typeKey);
    if (!type) {
      issues.push({ path, message: `${QUALITY_ROLE_LABELS[role]} : type d’élément inconnu « ${part.typeKey} ».` });
      continue;
    }
    const other = used.get(part.typeKey);
    if (other) issues.push({ path, message: `Le type « ${type.label} » joue déjà le rôle « ${QUALITY_ROLE_LABELS[other]} » : un type ne joue qu’un rôle.` });
    used.set(part.typeKey, role);
    types[role] = type;
  }
  const keyOf = (role: QualityRole): string[] => (config[role] ? [config[role]!.typeKey] : []);

  const { tests, executions, anomalies, reserves } = config;
  if (tests && types.tests) {
    const p = `${PREFIX}.tests`;
    if (tests.requirementField && !config.requirements) issues.push({ path: `${p}.requirementField`, message: 'Cas de test : déclarez le type des exigences avant le champ qui y mène.' });
    else if (!tests.requirementField && config.requirements) issues.push({ path: `${p}.requirementField`, message: 'Cas de test : désignez le champ qui relie un cas de test à son exigence.' });
    else checkReference(types.tests, tests.requirementField, keyOf('requirements'), `${p}.requirementField`, 'Exigence vérifiée', issues);
    checkStates(def, types.tests, tests.passedStates, tests.failedStates, p, issues);
  }
  if (executions && types.executions) {
    const p = `${PREFIX}.executions`;
    if (!tests) issues.push({ path: `${p}.testField`, message: 'Exécutions : déclarez d’abord le type des cas de test.' });
    else checkReference(types.executions, executions.testField, keyOf('tests'), `${p}.testField`, 'Cas de test exécuté', issues);
    if (!config.campaigns) issues.push({ path: `${p}.campaignField`, message: 'Exécutions : déclarez d’abord le type des campagnes.' });
    else checkReference(types.executions, executions.campaignField, keyOf('campaigns'), `${p}.campaignField`, 'Campagne', issues);
    checkStates(def, types.executions, executions.passedStates, executions.failedStates, p, issues);
  }
  if (anomalies && types.anomalies) {
    const p = `${PREFIX}.anomalies`;
    const targets = [...keyOf('tests'), ...keyOf('executions')];
    if (targets.length === 0) issues.push({ path: `${p}.linkField`, message: 'Anomalies : déclarez d’abord le type des cas de test ou des exécutions.' });
    else checkReference(types.anomalies, anomalies.linkField, targets, `${p}.linkField`, 'Origine de l’anomalie', issues);
    if (anomalies.severityField) {
      const f = types.anomalies.fields.find((x) => x.key === anomalies.severityField);
      if (!f) issues.push({ path: `${p}.severityField`, message: `Gravité : champ « ${anomalies.severityField} » inconnu dans le type « ${types.anomalies.label} ».` });
      else if (f.type !== 'enum') issues.push({ path: `${p}.severityField`, message: `Gravité : le champ « ${f.label} » doit être de type enum (actuellement ${f.type}).` });
    }
    if (!findWorkflow(def, types.anomalies.key)) issues.push({ path: `${p}.typeKey`, message: `Le type « ${types.anomalies.label} » n’a pas de statuts : une anomalie ouverte ne peut pas être distinguée d’une anomalie close.` });
  }
  if (reserves && types.reserves) {
    const p = `${PREFIX}.reserves`;
    if (reserves.campaignField && !config.campaigns) issues.push({ path: `${p}.campaignField`, message: 'Réserves : déclarez d’abord le type des campagnes.' });
    else checkReference(types.reserves, reserves.campaignField, keyOf('campaigns'), `${p}.campaignField`, 'Campagne', issues);
    if (!findWorkflow(def, types.reserves.key)) issues.push({ path: `${p}.typeKey`, message: `Le type « ${types.reserves.label} » n’a pas de statuts : une réserve levée ne peut pas être distinguée d’une réserve ouverte.` });
  }
  return issues;
}

/** Validation structurelle puis, si une définition est fournie, cohérence croisée. */
export function validateQualityConfig(block: unknown, def?: MethodDefinition): { config: QualityConfig | null; issues: Issue[] } {
  const parsed = QualityConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data;
  const issues = def ? crossCheckQualityConfig(config, def) : [];
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

/** Variante pour un appelant qui reçoit une définition brute : elle est d'abord lue telle qu'elle se déclare (SM-13). */
export function validateQualityBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateQualityConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateQualityConfig(block, read.definition).issues;
}

/** Configuration effective pour une méthode. */
export function resolveQualityConfig(def: MethodDefinition): QualityConfigState {
  const block = def.modules?.[QUALITY_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateQualityConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
