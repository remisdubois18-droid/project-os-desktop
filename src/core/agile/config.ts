/**
 * Configuration du suivi agile : bloc `modules.agile` d'une définition de méthode (BAO-19 ; UC-07, UC-11, UC-16).
 * La méthode DÉCLARE quel type est le sprint, quels types portent des points, par quel champ, et quel champ relie un élément à son
 * sprint. Aucun nom de type ni aucune valeur métier n'est codé ici : sans bloc, l'outil ne s'affiche pas ; un bloc invalide est
 * rendu avec ses problèmes (chemin `modules.agile.…`), jamais par une exception. Types sans contrat d'API : aucune méthode d'API.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { findType } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';

export const AGILE_MODULE_ID = 'agile';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const AgileItemConfigSchema = z.strictObject({
  /** Type d'élément qui porte des points (ex. un élément du carnet). */
  typeKey: keySchema,
  /** Champ `number` des points. */
  pointsField: keySchema,
  /** Champ `reference` vers le type sprint. */
  sprintField: keySchema,
  /** Champ `reference` vers le type version (D-803) ; facultatif, demande `versionType`. */
  versionField: keySchema.optional(),
});

export const AgileConfigSchema = z.strictObject({
  /** Type dont les rôles `start` et `due` donnent les dates du sprint ; « terminé » = état de catégorie `done`. */
  sprintType: keySchema,
  items: z.array(AgileItemConfigSchema).min(1, 'Au moins un type d’élément portant des points.').max(20),
  /** Type des versions livrées, compté sous les sprints (D-803) ; facultatif. */
  versionType: keySchema.optional(),
  /** Libellé de l'unité affichée (ex. « points », « jours »). */
  unit: z.string().trim().min(1, 'Unité obligatoire (ex. « points »).').max(20),
  /** Nombre de sprints terminés pris dans la moyenne de vélocité. */
  velocityWindow: z.number().int('Nombre entier de sprints.').min(1, 'Au moins un sprint dans la moyenne.').max(50),
});

export type AgileItemConfig = z.infer<typeof AgileItemConfigSchema>;
export type AgileConfig = z.infer<typeof AgileConfigSchema>;

/** Configuration effective d'une méthode : `none` sans bloc ; `method` avec bloc, valide (`config`) ou non (`issues`). */
export interface AgileConfigState {
  config: AgileConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = 'modules.agile';

function checkSprintType(type: ObjectTypeDef | undefined, key: string, issues: Issue[]): void {
  const path = `${PREFIX}.sprintType`;
  if (!type) return void issues.push({ path, message: `Type de sprint inconnu : ${key}.` });
  if (!type.roles?.start) issues.push({ path, message: `Le type « ${type.label} » doit désigner sa date de début (rôle « start »).` });
  if (!type.roles?.due) issues.push({ path, message: `Le type « ${type.label} » doit désigner sa date de fin (rôle « due »).` });
  if (!type.workflow) issues.push({ path, message: `Le type « ${type.label} » doit avoir des statuts : un sprint est terminé quand son statut est de catégorie « terminé ».` });
}

function checkVersionType(config: AgileConfig, def: MethodDefinition, issues: Issue[]): void {
  if (config.versionType === undefined) return;
  const path = `${PREFIX}.versionType`;
  const type = findType(def, config.versionType);
  if (!type) return void issues.push({ path, message: `Type de version inconnu : ${config.versionType}.` });
  if (config.versionType === config.sprintType) issues.push({ path, message: `Le type « ${type.label} » est déjà le type de sprint : il ne peut pas être aussi la version.` });
  if (config.items.some((i) => i.typeKey === config.versionType)) issues.push({ path, message: `Le type « ${type.label} » porte déjà des points : il ne peut pas être aussi la version.` });
  if (!type.workflow) issues.push({ path, message: `Le type « ${type.label} » doit avoir des statuts : une version est livrée quand son statut est de catégorie « terminé ».` });
  if (!config.items.some((i) => i.versionField !== undefined)) issues.push({ path, message: 'Choisissez le champ qui relie un élément à sa version.' });
}

/** Cohérence du bloc avec une définition : types et champs désignés existent et sont bien typés. */
export function crossCheckAgileConfig(config: AgileConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const sprint = findType(def, config.sprintType);
  checkSprintType(sprint, config.sprintType, issues);
  checkVersionType(config, def, issues);
  config.items.forEach((cfg, i) => {
    const p = `${PREFIX}.items.${i}`;
    const type = findType(def, cfg.typeKey);
    if (!type) return void issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
    if (cfg.typeKey === config.sprintType) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » est déjà le type de sprint : il ne peut pas porter les points.` });
    const points = type.fields.find((f) => f.key === cfg.pointsField);
    if (!points) issues.push({ path: `${p}.pointsField`, message: `Points : champ « ${cfg.pointsField} » inconnu dans le type « ${type.label} ».` });
    else if (points.type !== 'number') issues.push({ path: `${p}.pointsField`, message: `Points : le champ « ${points.label} » doit être de type number (actuellement ${points.type}).` });
    const ref = type.fields.find((f) => f.key === cfg.sprintField);
    if (!ref) issues.push({ path: `${p}.sprintField`, message: `Sprint : champ « ${cfg.sprintField} » inconnu dans le type « ${type.label} ».` });
    else if (ref.type !== 'reference') issues.push({ path: `${p}.sprintField`, message: `Sprint : le champ « ${ref.label} » doit être de type reference (actuellement ${ref.type}).` });
    else if (ref.refType !== config.sprintType) {
      issues.push({ path: `${p}.sprintField`, message: `Sprint : le champ « ${ref.label} » doit viser le type de sprint « ${sprint?.label ?? config.sprintType} » (il vise « ${ref.refType ?? '—'} »).` });
    }
    if (cfg.versionField === undefined) return;
    const version = type.fields.find((f) => f.key === cfg.versionField);
    const path = `${p}.versionField`;
    if (config.versionType === undefined) issues.push({ path, message: 'Version : choisissez d’abord le type qui représente la version.' });
    else if (!version) issues.push({ path, message: `Version : champ « ${cfg.versionField} » inconnu dans le type « ${type.label} ».` });
    else if (version.type !== 'reference' || version.refType !== config.versionType) issues.push({ path, message: `Version : le champ « ${version.label} » doit être un lien vers le type « ${findType(def, config.versionType)?.label ?? config.versionType} ».` });
  });
  return issues;
}

/** Validation structurelle, unicité et, si une définition est fournie, cohérence croisée. Ne lève jamais. */
export function validateAgileConfig(block: unknown, def?: MethodDefinition): { config: AgileConfig | null; issues: Issue[] } {
  const parsed = AgileConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data;
  const issues: Issue[] = [];
  const seen = new Set<string>();
  config.items.forEach((t, i) => {
    if (seen.has(t.typeKey)) issues.push({ path: `${PREFIX}.items.${i}.typeKey`, message: `Type porteur de points configuré deux fois : ${t.typeKey}.` });
    seen.add(t.typeKey);
  });
  if (def) issues.push(...crossCheckAgileConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

/** Variante du crochet `validateMethodBlock` : la définition fournie est d'abord jugée telle qu'elle se déclare. */
export function validateAgileBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateAgileConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateAgileConfig(block, read.definition).issues;
}

/** Configuration effective d'une méthode (y compris publiée avec un bloc faux : `config` nul, problèmes rendus). */
export function resolveAgileConfig(def: MethodDefinition): AgileConfigState {
  const block = def.modules?.[AGILE_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateAgileConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
