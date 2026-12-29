/**
 * Réglage de l'espace « Formations » : bloc `modules.training` d'une définition de méthode (D-801, UC-16). Trois types : la formation (le
 * sujet), la session (un jour, un lieu, des places) et l'inscription (une personne).
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { findWorkflow } from '../domain/method-model';
import { BlockCheck } from '../domain/block-check';

export const TRAINING_MODULE_ID = 'training';

export const TrainingConfigSchema = z.strictObject({
  courses: z.strictObject({
    typeKey: keySchema,
    /** Nombre de mois au bout desquels la formation est à refaire. */
    validityMonthsField: keySchema.optional(),
    /** Places d'une session qui n'en dit rien. */
    seatsField: keySchema.optional(),
  }),
  sessions: z.strictObject({
    typeKey: keySchema,
    courseField: keySchema,
    dateField: keySchema,
    endField: keySchema.optional(),
    seatsField: keySchema.optional(),
    placeField: keySchema.optional(),
    trainerField: keySchema.optional(),
    /** Horaire écrit librement (« 9 h – 12 h ») : repris dans la convocation (D-1114). */
    hoursField: keySchema.optional(),
  }),
  registrations: z.strictObject({
    typeKey: keySchema,
    courseField: keySchema,
    /** Vide sur une inscription : la personne est à placer. */
    sessionField: keySchema,
    personField: keySchema,
    /** Jour où la personne a suivi la formation. */
    trainedOnField: keySchema.optional(),
    /** Adresse où convoquer la personne ; sans ce champ, elle se saisit à chaque envoi et n'est pas gardée (D-1114). */
    emailField: keySchema.optional(),
    /** Jour où la convocation est partie. */
    calledField: keySchema.optional(),
    /** Statuts posés par la feuille de présence. */
    registeredState: keySchema,
    trainedState: keySchema,
    absentState: keySchema,
  }),
});
export type TrainingConfig = z.infer<typeof TrainingConfigSchema>;

export interface TrainingConfigState {
  config: TrainingConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${TRAINING_MODULE_ID}`;

function crossCheck(config: TrainingConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const { courses, sessions, registrations: reg } = config;
  if (new Set([courses.typeKey, sessions.typeKey, reg.typeKey]).size < 3) c.add('courses.typeKey', 'La formation, la session et l’inscription sont trois types différents.');
  const course = c.type('courses.typeKey', courses.typeKey);
  const session = c.type('sessions.typeKey', sessions.typeKey);
  const registration = c.type('registrations.typeKey', reg.typeKey);
  if (course) {
    c.field('courses.validityMonthsField', course, courses.validityMonthsField, 'À refaire après (mois)', ['number']);
    c.field('courses.seatsField', course, courses.seatsField, 'Places par session', ['number']);
  }
  if (session) {
    c.link('sessions.courseField', session, sessions.courseField, 'Formation de la session', courses.typeKey);
    c.field('sessions.dateField', session, sessions.dateField, 'Date de la session', ['date']);
    c.field('sessions.endField', session, sessions.endField, 'Dernier jour de la session', ['date']);
    c.field('sessions.seatsField', session, sessions.seatsField, 'Places', ['number']);
    c.field('sessions.placeField', session, sessions.placeField, 'Lieu', ['text']);
    c.field('sessions.trainerField', session, sessions.trainerField, 'Qui forme', ['person', 'text']);
    c.field('sessions.hoursField', session, sessions.hoursField, 'Horaires', ['text']);
  }
  if (registration) {
    c.link('registrations.courseField', registration, reg.courseField, 'Formation demandée', courses.typeKey);
    c.link('registrations.sessionField', registration, reg.sessionField, 'Session', sessions.typeKey);
    c.field('registrations.personField', registration, reg.personField, 'Personne', ['person'], true);
    c.field('registrations.trainedOnField', registration, reg.trainedOnField, 'Formation suivie le', ['date'], true);
    c.field('registrations.emailField', registration, reg.emailField, 'Courriel', ['text'], true);
    c.field('registrations.calledField', registration, reg.calledField, 'Convoquée le', ['date'], true);
    if (reg.calledField !== undefined && reg.calledField === reg.trainedOnField) c.add('registrations.calledField', 'La convocation et la formation suivie sont deux dates différentes.');
    c.state('registrations.registeredState', registration, reg.registeredState, 'Inscrite', 'open');
    c.state('registrations.trainedState', registration, reg.trainedState, 'Formation suivie', 'done');
    c.state('registrations.absentState', registration, reg.absentState, 'Absence', 'open');
    if (reg.absentState === reg.registeredState) c.add('registrations.absentState', 'Le statut « absence » doit être différent du statut « inscrite ».');
    // Une personne inscrite arrive dans le premier statut : c'est lui que l'écran compte comme une place prise.
    const initial = findWorkflow(def, registration.key)?.initial;
    if (initial !== undefined && initial !== reg.registeredState) c.add('registrations.registeredState', 'Le statut « inscrite » doit être le premier statut de l’inscription.');
  }
  return c.issues;
}

export function validateTrainingConfig(block: unknown, def?: MethodDefinition): { config: TrainingConfig | null; issues: Issue[] } {
  const parsed = TrainingConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateTrainingBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateTrainingConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateTrainingConfig(block, read.definition).issues;
}

export function resolveTrainingConfig(def: MethodDefinition): TrainingConfigState {
  const block = def.modules?.[TRAINING_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateTrainingConfig(block, def), source: 'method' };
}
