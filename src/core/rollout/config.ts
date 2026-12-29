/**
 * Configuration du suivi d'un déploiement : bloc `modules.rollout` d'une définition de méthode (D-779 ; UC-07, UC-11, UC-16).
 * Une grille = un type d'élément (une ligne par site, poste, service ou application) et des étapes ; chaque étape a sa date prévue et sa date
 * de fin, deux champs du type. La même forme sert à une migration ou à un inventaire. Aucun nom de type ni d'étape n'est codé ici : sans bloc,
 * la rubrique ne s'affiche pas ; un bloc faux est rendu avec ses problèmes, jamais par une exception.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { findType, findWorkflow } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';
import { resolveProcurementConfig } from '../procurement/config';
import { equipmentTypeKeys } from '../procurement/follow-up';

export const ROLLOUT_MODULE_ID = 'rollout';
export const GRIDS_MAX = 6;
export const STEPS_MAX = 12;

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const RolloutStepSchema = z.strictObject({
  key: keySchema,
  label: z.string().trim().min(1, 'Le nom de l’étape est obligatoire.').max(60),
  /** Champ `date` : jour prévu. */
  plannedField: keySchema,
  /** Champ `date` : jour où l'étape a été faite ; rempli, l'étape est faite. */
  doneField: keySchema,
});

export const RolloutGridSchema = z.strictObject({
  /** Type dont chaque élément est une ligne. */
  typeKey: keySchema,
  /** Champ `reference` vers le type des vagues. */
  waveField: keySchema.optional(),
  /** Champ à choix : site, poste, service, application… */
  kindField: keySchema.optional(),
  /** Champ à choix ou texte court : le lieu ou le service qui reçoit. */
  placeField: keySchema.optional(),
  /** Champ texte : pourquoi la ligne est bloquée. */
  reasonField: keySchema.optional(),
  /** Champ à choix multiples dont les choix sont les étapes : celles qui ne concernent pas la ligne. */
  skippedField: keySchema.optional(),
  /** Champ « lien » vers le matériel suivi dans les achats (D-782). */
  equipmentField: keySchema.optional(),
  steps: z.array(RolloutStepSchema).min(1, 'Au moins une étape.').max(STEPS_MAX),
});

export const RolloutConfigSchema = z.strictObject({
  /** Type des vagues ; ses rôles `start` et `due` donnent les dates. */
  waveType: keySchema.optional(),
  grids: z.array(RolloutGridSchema).min(1, 'Au moins une grille.').max(GRIDS_MAX),
});

export type RolloutStep = z.infer<typeof RolloutStepSchema>;
export type RolloutGrid = z.infer<typeof RolloutGridSchema>;
export type RolloutConfig = z.infer<typeof RolloutConfigSchema>;

/** `none` sans bloc ; `method` avec bloc, valide (`config`) ou non (`issues`). */
export interface RolloutConfigState {
  config: RolloutConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = 'modules.rollout';

function checkGrid(grid: RolloutGrid, type: ObjectTypeDef, def: MethodDefinition, waveType: string | undefined, path: string): Issue[] {
  const issues: Issue[] = [];
  const say = (at: string, message: string) => issues.push({ path: `${path}.${at}`, message });
  const field = (at: string, key: string | undefined, what: string, types: readonly FieldType[]): FieldDef | null => {
    if (key === undefined) return null;
    const f = type.fields.find((x) => x.key === key);
    if (!f) say(at, `${what} : le champ « ${key} » n’existe pas dans le type « ${type.label} ».`);
    else if (!types.includes(f.type)) say(at, `${what} : le champ « ${f.label} » n’a pas la bonne nature.`);
    else if (f.formula) say(at, `${what} : le champ « ${f.label} » est calculé, il ne se remplit pas.`);
    else return f;
    return null;
  };
  if (!findWorkflow(def, type.key)?.states.some((s) => s.category === 'done')) say('typeKey', `Le type « ${type.label} » doit avoir des statuts, dont un qui termine.`);
  const wave = field('waveField', grid.waveField, 'Vague', ['reference']);
  if (wave && (waveType === undefined || wave.refType !== waveType)) say('waveField', `Vague : le champ « ${wave.label} » doit désigner le type des vagues.`);
  field('kindField', grid.kindField, 'Nature', ['enum']);
  field('placeField', grid.placeField, 'Lieu ou service', ['enum', 'text']);
  field('reasonField', grid.reasonField, 'Raison du blocage', ['text', 'longtext']);
  const equipment = field('equipmentField', grid.equipmentField, 'Matériel', ['reference', 'references']);
  if (equipment && !equipmentTypeKeys(resolveProcurementConfig(def).config).includes(equipment.refType ?? '')) say('equipmentField', `Matériel : le champ « ${equipment.label} » doit désigner un matériel suivi dans « Marchés et achats ».`);
  const used = new Set<string>();
  const keys = new Set<string>();
  grid.steps.forEach((step, i) => {
    if (keys.has(step.key)) say(`steps.${i}.key`, `L’étape « ${step.label} » est écrite deux fois.`);
    keys.add(step.key);
    for (const [at, key, what] of [['plannedField', step.plannedField, 'date prévue'], ['doneField', step.doneField, 'date de fin']] as const) {
      field(`steps.${i}.${at}`, key, `Étape « ${step.label} », ${what}`, ['date']);
      if (used.has(key)) say(`steps.${i}.${at}`, `Étape « ${step.label} » : le champ « ${key} » sert déjà. Chaque étape a ses deux dates.`);
      used.add(key);
    }
  });
  const skipped = field('skippedField', grid.skippedField, 'Étapes sans objet', ['multienum']);
  if (skipped && grid.steps.some((s) => !skipped.options?.some((o) => o.key === s.key))) say('skippedField', `Étapes sans objet : le champ « ${skipped.label} » doit proposer chaque étape.`);
  return issues;
}

/** Cohérence du bloc avec une définition : types et champs désignés existent et sont de la bonne nature. */
export function crossCheckRolloutConfig(config: RolloutConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  if (config.waveType !== undefined) {
    const wave = findType(def, config.waveType);
    if (!wave) issues.push({ path: `${PREFIX}.waveType`, message: `Type des vagues inconnu : ${config.waveType}.` });
    if (config.grids.some((g) => g.typeKey === config.waveType)) issues.push({ path: `${PREFIX}.waveType`, message: 'Le type des vagues ne peut pas servir aussi de ligne.' });
  }
  config.grids.forEach((grid, i) => {
    const path = `${PREFIX}.grids.${i}`;
    const type = findType(def, grid.typeKey);
    if (!type) issues.push({ path: `${path}.typeKey`, message: `Type d’élément inconnu : ${grid.typeKey}.` });
    else issues.push(...checkGrid(grid, type, def, config.waveType, path));
  });
  return issues;
}

/** Validation de la forme, unicité et, si une définition est fournie, cohérence croisée. Ne lève jamais. */
export function validateRolloutConfig(block: unknown, def?: MethodDefinition): { config: RolloutConfig | null; issues: Issue[] } {
  const parsed = RolloutConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const config = parsed.data;
  const issues: Issue[] = [];
  const seen = new Set<string>();
  config.grids.forEach((g, i) => {
    if (seen.has(g.typeKey)) issues.push({ path: `${PREFIX}.grids.${i}.typeKey`, message: `Deux grilles suivent le même type : ${g.typeKey}.` });
    seen.add(g.typeKey);
  });
  if (def) issues.push(...crossCheckRolloutConfig(config, def));
  return issues.length > 0 ? { config: null, issues } : { config, issues: [] };
}

/** Crochet `validateMethodBlock` : la définition fournie est d'abord jugée telle qu'elle se déclare. */
export function validateRolloutBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateRolloutConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateRolloutConfig(block, read.definition).issues;
}

/** Configuration effective d'une méthode, y compris publiée avec un bloc faux : `config` nul, problèmes rendus. */
export function resolveRolloutConfig(def: MethodDefinition): RolloutConfigState {
  const block = def.modules?.[ROLLOUT_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateRolloutConfig(block, def);
  return { config, source: 'method', issues };
}

const known = new WeakMap<MethodDefinition, RolloutConfig | null>();
/** Configuration valide d'une méthode, lue une seule fois par définition : pour ce qui la demande à chaque élément. */
export function rolloutConfigOf(def: MethodDefinition): RolloutConfig | null {
  if (!def.modules?.[ROLLOUT_MODULE_ID]) return null;
  let config = known.get(def);
  if (config === undefined) known.set(def, (config = resolveRolloutConfig(def).config));
  return config;
}

/** Type des vagues de la méthode ; `null` sans suivi de déploiement par vagues. */
export const waveTypeOf = (def: MethodDefinition): string | null => rolloutConfigOf(def)?.waveType ?? null;
