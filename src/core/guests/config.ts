/**
 * Réglage de la rubrique « Invités et programme » : bloc `modules.guests` d'une définition de méthode (D-1110, D-1112 ; UC-16). Deux parties
 * facultatives : le type dont les éléments forment le programme, et le type des invités.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { BlockCheck } from '../domain/block-check';
import { readDeclared } from '../domain/method-reader';

export const GUESTS_MODULE_ID = 'guests';

export const ProgrammeConfigSchema = z.strictObject({
  typeKey: keySchema,
  dateField: keySchema,
  /** Horaire écrit librement (« 14 h – 15 h 30 ») : lu par `readHours`. */
  hoursField: keySchema.optional(),
  placeField: keySchema.optional(),
  speakerField: keySchema.optional(),
});

export const GuestsPartSchema = z.strictObject({
  typeKey: keySchema,
  /** Un texte : la personne n'entre pas dans la liste des personnes. Une personne de cette liste est aussi admise. */
  nameField: keySchema,
  organisationField: keySchema.optional(),
  emailField: keySchema.optional(),
  /** Nombre de personnes qui viennent avec elle. */
  companionsField: keySchema.optional(),
  /** Temps du programme où elle est invitée ; vide : tout l'événement. */
  momentsField: keySchema.optional(),
  invitedOnField: keySchema.optional(),
  /** Oui ou non : arrivée le jour même. */
  presentField: keySchema.optional(),
  invitedState: keySchema,
  comingState: keySchema,
});

export const GuestsConfigSchema = z.strictObject({ programme: ProgrammeConfigSchema.optional(), guests: GuestsPartSchema.optional() }).refine((c) => c.programme || c.guests, 'Réglez le programme, les invités, ou les deux.');
export type GuestsConfig = z.infer<typeof GuestsConfigSchema>;
export type GuestsPart = NonNullable<GuestsConfig['guests']>;
export type ProgrammeConfig = NonNullable<GuestsConfig['programme']>;

export interface GuestsConfigState {
  config: GuestsConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${GUESTS_MODULE_ID}`;

function crossCheck(config: GuestsConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const p = config.programme;
  const moment = p && c.type('programme.typeKey', p.typeKey);
  if (p && moment) {
    c.field('programme.dateField', moment, p.dateField, 'Date', ['date']);
    c.field('programme.hoursField', moment, p.hoursField, 'Horaire', ['text']);
    c.field('programme.placeField', moment, p.placeField, 'Salle ou lieu', ['text']);
    c.field('programme.speakerField', moment, p.speakerField, 'Animé par', ['person', 'text']);
  }
  const g = config.guests;
  const guest = g && c.type('guests.typeKey', g.typeKey);
  if (g && guest) {
    if (g.typeKey === p?.typeKey) c.add('guests.typeKey', 'Le programme et les invités sont deux types différents.');
    c.field('guests.nameField', guest, g.nameField, 'Nom', ['text', 'person'], true);
    c.field('guests.organisationField', guest, g.organisationField, 'Organisation', ['text'], true);
    c.field('guests.emailField', guest, g.emailField, 'Courriel', ['text'], true);
    c.field('guests.companionsField', guest, g.companionsField, 'Nombre d’accompagnants', ['number']);
    c.field('guests.invitedOnField', guest, g.invitedOnField, 'Invitation envoyée le', ['date'], true);
    c.field('guests.presentField', guest, g.presentField, 'Arrivée le jour même', ['boolean'], true);
    if (g.momentsField && !p) c.add('guests.momentsField', 'Temps du programme : choisissez d’abord le type qui porte le programme.');
    else if (p) c.link('guests.momentsField', guest, g.momentsField, 'Temps du programme', p.typeKey, true);
    c.state('guests.invitedState', guest, g.invitedState, 'Invitation envoyée', 'open');
    c.state('guests.comingState', guest, g.comingState, 'Vient', 'done');
    const written = [g.nameField, g.organisationField, g.emailField].filter((k) => k !== undefined);
    if (new Set(written).size < written.length) c.add('guests.nameField', 'Le nom, l’organisation et le courriel sont trois champs différents.');
  }
  return c.issues;
}

export function validateGuestsConfig(block: unknown, def?: MethodDefinition): { config: GuestsConfig | null; issues: Issue[] } {
  const parsed = GuestsConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateGuestsBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateGuestsConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateGuestsConfig(block, read.definition).issues;
}

export function resolveGuestsConfig(def: MethodDefinition): GuestsConfigState {
  const block = def.modules?.[GUESTS_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateGuestsConfig(block, def), source: 'method' };
}

/** Champ qui porte le nom d'une personne invitée, pour ce type ; masqué et remplacé comme un champ « personne », quel que soit son libellé. */
export function guestNameKey(def: MethodDefinition, typeKey: string | null): string | null {
  const guests = (def.modules?.[GUESTS_MODULE_ID] as { guests?: { typeKey?: unknown; nameField?: unknown } } | null | undefined)?.guests;
  return typeKey !== null && guests?.typeKey === typeKey && typeof guests.nameField === 'string' ? guests.nameField : null;
}
