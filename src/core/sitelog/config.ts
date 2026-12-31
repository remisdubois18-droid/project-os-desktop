/**
 * Réglage du « Journal de chantier » : bloc `modules.sitelog` d'une définition de méthode (D-1340, UC-16). Un seul type : une journée. Le bloc dit
 * où se lisent la météo, les effectifs, les travaux, les livraisons et les incidents. Seule la date est obligatoire.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { BlockCheck } from '../domain/block-check';
import { readDeclared } from '../domain/method-reader';
import { usedElsewhere } from '../followups/config';

export const SITELOG_MODULE_ID = 'sitelog';

export const SitelogConfigSchema = z.strictObject({
  typeKey: keySchema,
  dateField: keySchema,
  morningField: keySchema.optional(),
  afternoonField: keySchema.optional(),
  lowField: keySchema.optional(),
  highField: keySchema.optional(),
  /** Heures de travail perdues à cause du temps. */
  lostHoursField: keySchema.optional(),
  /** Une ligne par entreprise : « Maçonnerie : 4 » (`crew.ts`). */
  crewField: keySchema.optional(),
  workField: keySchema.optional(),
  /** Une livraison par ligne. */
  deliveriesField: keySchema.optional(),
  /** Un incident par ligne. */
  incidentsField: keySchema.optional(),
  photosField: keySchema.optional(),
});
export type SitelogConfig = z.infer<typeof SitelogConfigSchema>;
/** Champs que la fenêtre d'une journée remplit. */
/** D-1521 : conseil sous « Incidents », à l'écran comme sur le téléphone. */
export const INCIDENTS_ADVICE = 'Sans le nom ni la blessure d’une personne.';

export type SitelogField = Exclude<keyof SitelogConfig, 'typeKey' | 'photosField'>;

export interface SitelogConfigState {
  config: SitelogConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${SITELOG_MODULE_ID}`;

function crossCheck(config: SitelogConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const type = c.type('typeKey', config.typeKey);
  if (!type) return c.issues;
  // Une réunion, un document ou une action a déjà ses écrans et ses dates : une journée de chantier est un simple constat.
  if (type.traits.length > 0 || usedElsewhere(def, type.key, SITELOG_MODULE_ID)) c.add('typeKey', `Le type « ${type.label} » a déjà un usage dans la méthode : le journal demande un type à part.`);
  if (type.workflow !== undefined || type.roles?.due) c.add('typeKey', `Le type « ${type.label} » a un statut ou une échéance : une journée notée n’est pas un travail à faire.`);
  c.field('dateField', type, config.dateField, 'Date', ['date'], true);
  c.field('morningField', type, config.morningField, 'Météo du matin', ['enum'], true);
  c.field('afternoonField', type, config.afternoonField, 'Météo de l’après-midi', ['enum'], true);
  c.field('lowField', type, config.lowField, 'Température la plus basse', ['number'], true);
  c.field('highField', type, config.highField, 'Température la plus haute', ['number'], true);
  c.field('lostHoursField', type, config.lostHoursField, 'Heures perdues', ['number'], true);
  c.field('crewField', type, config.crewField, 'Effectifs', ['longtext'], true);
  c.field('workField', type, config.workField, 'Travaux du jour', ['longtext'], true);
  c.field('deliveriesField', type, config.deliveriesField, 'Livraisons', ['longtext'], true);
  c.field('incidentsField', type, config.incidentsField, 'Incidents', ['longtext'], true);
  c.field('photosField', type, config.photosField, 'Photos', ['file']);
  // La fenêtre écrit chaque champ : deux usages du même champ s'effaceraient l'un l'autre.
  const seen = new Set<string>();
  for (const [key, field] of Object.entries(config)) {
    if (key === 'typeKey' || field === undefined) continue;
    if (seen.has(field)) c.add(key, `Le champ « ${type.fields.find((f) => f.key === field)?.label ?? field} » sert déjà à autre chose : choisissez-en un autre.`);
    seen.add(field);
  }
  return c.issues;
}

/** Forme du bloc et, avec une définition, cohérence avec elle. */
export function validateSitelogConfig(block: unknown, def?: MethodDefinition): { config: SitelogConfig | null; issues: Issue[] } {
  const parsed = SitelogConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateSitelogBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateSitelogConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateSitelogConfig(block, read.definition).issues;
}

export function resolveSitelogConfig(def: MethodDefinition): SitelogConfigState {
  const block = def.modules?.[SITELOG_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateSitelogConfig(block, def), source: 'method' };
}
