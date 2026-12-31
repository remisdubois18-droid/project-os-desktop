/**
 * Réglage de l'espace « Réserves et visites » : bloc `modules.visits` d'une définition de méthode (D-791, UC-16, UC-20).
 * Le bloc dit quel type porte les réserves, où se lisent l'entreprise, le lieu, le plan et les photos, et quel type porte les visites.
 * La personne et l'échéance sont celles du type (rôles « responsable » et « échéance »).
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { BlockCheck } from '../domain/block-check';
import { readDeclared } from '../domain/method-reader';

export const VISITS_MODULE_ID = 'visits';

export const ReservesConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Entreprise qui doit lever la réserve. */
  companyField: keySchema.optional(),
  /** Lieu, en quelques mots. */
  placeField: keySchema.optional(),
  /** Document où la réserve est placée : un PDF ou une image. */
  planField: keySchema.optional(),
  /** Endroit sur ce plan, écrit par « Placer sur le plan… » (`place.ts`). */
  spotField: keySchema.optional(),
  photosField: keySchema.optional(),
  /** Visite où la réserve a été vue. */
  visitField: keySchema.optional(),
  /** Jour de la levée, choisi dans « Lever… » ou posé avec le statut (`lifted.ts`). */
  liftedField: keySchema.optional(),
});

export const VisitTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  dateField: keySchema,
  placeField: keySchema.optional(),
  peopleField: keySchema.optional(),
  notesField: keySchema.optional(),
  photosField: keySchema.optional(),
});

export const VisitsConfigSchema = z.strictObject({ reserves: ReservesConfigSchema, visits: VisitTypeConfigSchema.optional() });

export type ReservesConfig = z.infer<typeof ReservesConfigSchema>;
export type VisitTypeConfig = z.infer<typeof VisitTypeConfigSchema>;
export type VisitsConfig = z.infer<typeof VisitsConfigSchema>;

export interface VisitsConfigState {
  config: VisitsConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${VISITS_MODULE_ID}`;

function crossCheck(config: VisitsConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const { reserves: r, visits: v } = config;
  const type = c.type('reserves.typeKey', r.typeKey);
  if (type) {
    c.named('reserves.companyField', type, r.companyField, 'Entreprise');
    c.named('reserves.placeField', type, r.placeField, 'Lieu');
    c.field('reserves.photosField', type, r.photosField, 'Photos', ['file']);
    c.field('reserves.spotField', type, r.spotField, 'Endroit sur le plan', ['text'], true);
    c.field('reserves.liftedField', type, r.liftedField, 'Levée le', ['date'], true);
    // Ces champs sont écrits d'un clic : partagés avec un autre usage, ils effaceraient ce qui s'y trouve.
    const uses = [r.companyField, r.placeField, r.photosField, r.planField, r.visitField, r.spotField, r.liftedField, ...Object.values(type.roles ?? {})];
    for (const [key, field] of [['spotField', r.spotField], ['liftedField', r.liftedField]] as const) {
      if (field !== undefined && uses.filter((x) => x === field).length > 1) c.add(`reserves.${key}`, `Le champ « ${type.fields.find((f) => f.key === field)?.label ?? field} » sert déjà à autre chose : choisissez-en un autre.`);
    }
    if (r.planField !== undefined) {
      const f = type.fields.find((x) => x.key === r.planField);
      const target = def.objectTypes.find((t) => t.key === f?.refType);
      if (f?.type !== 'reference' || !target?.traits.includes('document')) c.add('reserves.planField', 'Plan : le champ choisi doit désigner un document du projet.');
    }
    if ((r.planField === undefined) !== (r.spotField === undefined)) c.add(r.planField ? 'reserves.spotField' : 'reserves.planField', 'Le plan et l’endroit sur le plan se règlent ensemble.');
    if (r.visitField !== undefined && !v) c.add('reserves.visitField', 'Visite : choisissez d’abord le type qui porte les visites.');
    else if (v) c.link('reserves.visitField', type, r.visitField, 'Visite', v.typeKey);
  }
  const visit = v && c.type('visits.typeKey', v.typeKey);
  if (v && visit) {
    if (v.typeKey === r.typeKey) c.add('visits.typeKey', `Le type « ${visit.label} » porte déjà les réserves : une visite est d’un autre type.`);
    c.field('visits.dateField', visit, v.dateField, 'Date de la visite', ['date']);
    c.named('visits.placeField', visit, v.placeField, 'Lieu');
    c.field('visits.peopleField', visit, v.peopleField, 'Personnes présentes', ['people', 'text']);
    c.field('visits.notesField', visit, v.notesField, 'Constats', ['longtext', 'text']);
    c.field('visits.photosField', visit, v.photosField, 'Photos', ['file']);
  }
  return c.issues;
}

/** Forme du bloc et, avec une définition, cohérence avec elle. */
export function validateVisitsConfig(block: unknown, def?: MethodDefinition): { config: VisitsConfig | null; issues: Issue[] } {
  const parsed = VisitsConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateVisitsBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateVisitsConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateVisitsConfig(block, read.definition).issues;
}

export function resolveVisitsConfig(def: MethodDefinition): VisitsConfigState {
  const block = def.modules?.[VISITS_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateVisitsConfig(block, def), source: 'method' };
}
