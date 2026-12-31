/**
 * Accueil tenu sur un téléphone, à la porte d'un événement (D-1406, UC-16) : la liste à emporter, puis le retour des arrivées. Le fichier vient de
 * l'extérieur : bornes, forme stricte, textes propres. Il ne fait que noter des arrivées, il n'en retire jamais. Aucune adresse de courriel n'est
 * emportée.
 */
import { z } from 'zod';
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { missingRequired } from '../domain/field-rules';
import { findType } from '../domain/method-model';
import { isCleanText } from '../domain/project-file';
import { nameKey } from '../domain/person-name';
import { foldText } from '../domain/text';
import { pushTo } from '../domain/grouping';
import type { GuestsPart } from './config';
import { DOOR_NOTES, guestFields, isAtDoor, type GuestRow, type GuestsOverview } from './guests';

export const DOOR_FORMAT = 'project-os/accueil';
export const DOOR_VERSION = 1;
export const DOOR_EXTENSION = 'posaccueil';
export const DOOR_MAX_BYTES = 4 * 1024 * 1024;
/** Invités d'une page ; au-delà, un téléphone peine à la montrer. */
export const DOOR_GUESTS_MAX = 3000;
export const DOOR_ADDED_MAX = 300;
export const DOOR_NAME_MAX = 200;
export const DOOR_COMPANIONS_MAX = 999;

/** Contrôles et marques de sens de lecture : invisibles, ils maquillent un nom. */
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const line = z.string().max(DOOR_NAME_MAX).refine(isCleanText).transform((t) => t.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim());
const itemId = z.string().regex(/^[0-9a-f-]{16,64}$/);
const companions = z.number().int().min(0).max(DOOR_COMPANIONS_MAX);

const FileSchema = z
  .strictObject({
    format: z.literal(DOOR_FORMAT),
    version: z.literal(DOOR_VERSION),
    projectId: itemId,
    /** `companions` : seulement si quelqu'un l'a changé sur la page. */
    arrived: z.array(z.strictObject({ id: itemId, companions: companions.optional() })).max(DOOR_GUESTS_MAX),
    added: z.array(z.strictObject({ id: z.string().regex(/^[0-9a-f]{32}$/), name: line.pipe(z.string().min(1)), organisation: line, companions })).max(DOOR_ADDED_MAX),
  })
  .refine((f) => new Set(f.arrived.map((g) => g.id)).size === f.arrived.length && new Set(f.added.map((g) => g.id)).size === f.added.length);
export type DoorFile = z.infer<typeof FileSchema>;

/** `null` : ce n'est pas un fichier d'accueil. La forme est stricte : une clé inconnue, « __proto__ » compris, est refusée. */
export function parseDoorFile(content: string): DoorFile | null {
  try {
    const read = FileSchema.safeParse(JSON.parse(content.charCodeAt(0) === 0xfeff ? content.slice(1) : content));
    return read.success ? read.data : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ La page à emporter */

export interface DoorSheet {
  projectId: string;
  projectName: string;
  /** Ce que la méthode sait garder. `add` : une personne qui n'est pas sur la liste peut être notée. */
  asks: { companions: boolean; organisation: boolean; add: boolean };
  guests: { id: string; name: string; organisation: string | null; companions: number; note: string | null; expected: boolean; present: boolean }[];
  /** Invités laissés dans Project OS, faute de place. */
  left: number;
}

/** Une personne ajoutée à la porte ne porte que son nom : un autre champ obligatoire ferait refuser sa fiche au retour. */
const mayAdd = (def: MethodDefinition, config: GuestsPart): boolean =>
  missingRequired(findType(def, config.typeKey)!.fields, { [config.nameField]: 'x', [config.presentField!]: true }, { title: 'x' }).length === 0;

export function doorSheet(def: MethodDefinition, config: GuestsPart, o: GuestsOverview, project: { id: string; name: string }): DoorSheet {
  const guests = [...o.guests].sort((a, b) => Number(isAtDoor(b)) - Number(isAtDoor(a)));
  return {
    projectId: project.id,
    projectName: project.name,
    asks: { companions: !!config.companionsField, organisation: !!config.organisationField, add: mayAdd(def, config) },
    guests: guests.slice(0, DOOR_GUESTS_MAX).map((g) => ({ id: g.id, name: g.name, organisation: g.organisation, companions: Math.min(g.companions, DOOR_COMPANIONS_MAX), note: DOOR_NOTES[g.status], expected: isAtDoor(g), present: g.present })),
    left: Math.max(0, guests.length - DOOR_GUESTS_MAX),
  };
}

/* ------------------------------------------------------------------ Le retour */

export interface DoorArrival {
  guestId: string;
  name: string;
  organisation: string | null;
  /** Arrivée déjà notée dans le projet. */
  already: boolean;
  /** Accompagnants comptés à la porte, et ceux que la fiche annonce ; égaux, ou pas comptés : rien à corriger. */
  companions: number;
  was: number;
  /** Lignes ajoutées à la main sur la page et reconnues dans la liste : le même fichier, repris, ne les ajoute pas. */
  by: string[];
}
export interface DoorNewcomer {
  id: string;
  name: string;
  organisation: string;
  companions: number;
  /** Un invité du même nom est déjà arrivé : la même personne, ou une autre. */
  twin: boolean;
}
export interface DoorPlan {
  arrived: DoorArrival[];
  /** Personnes qui n'étaient pas sur la liste, à ajouter aux invités. */
  added: DoorNewcomer[];
  /** Déjà ajoutées par un import précédent, puis peut-être supprimées : elles ne reviennent pas. */
  known: number;
  /** Invités de la page qui ne sont plus dans le projet. */
  gone: number;
  problems: string[];
}

/** Invité déjà dans la liste sous ce nom, dans un sens ou dans l'autre ; plusieurs homonymes, ou une autre organisation : aucun. */
function listed(sameName: readonly GuestRow[], organisation: string): GuestRow | undefined {
  const there = sameName.filter((g) => organisation === '' || g.organisation === null || foldText(g.organisation) === foldText(organisation));
  return there.length === 1 ? there[0] : undefined;
}

/** `before` : personnes déjà ajoutées par les imports précédents, d'après le Journal. */
export function planArrivals(def: MethodDefinition, config: GuestsPart, o: GuestsOverview, file: DoorFile, before: ReadonlySet<string>): DoorPlan {
  const byId = new Map(o.guests.map((g) => [g.id, g]));
  const byName = new Map<string, GuestRow[]>();
  for (const g of o.guests) pushTo(byName, nameKey(g.name), g);
  const arrived = new Map<string, DoorArrival>();
  const counts = !!config.companionsField;
  const note = (g: GuestRow, n: number | undefined, by: string[]) =>
    arrived.set(g.id, { guestId: g.id, name: g.name, organisation: g.organisation, already: g.present, companions: counts && n !== undefined ? n : g.companions, was: g.companions, by });
  let gone = 0;
  for (const a of file.arrived) {
    const g = byId.get(a.id);
    if (g) note(g, a.companions, []);
    else gone++;
  }
  const added: DoorNewcomer[] = [];
  let known = 0;
  for (const a of file.added) {
    const g = before.has(a.id) ? undefined : listed(byName.get(nameKey(a.name)) ?? [], a.organisation);
    if (before.has(a.id)) known++;
    // Une personne n'arrive qu'une fois : si celle de ce nom est déjà là, c'est peut-être un homonyme. La personne qui relit le dit.
    else if (g && !g.present && !arrived.has(g.id)) note(g, a.companions || undefined, [a.id]);
    else added.push({ ...a, twin: g !== undefined });
  }
  return { arrived: [...arrived.values()], added, known, gone, problems: added.length > 0 && !mayAdd(def, config) ? ['La méthode demande d’autres champs pour ajouter un invité. Ajoutez d’abord ces personnes à la liste, puis reprenez le fichier.'] : [] };
}

/** Champs d'une personne ajoutée à la porte. */
export const newcomerFields = (def: MethodDefinition, config: GuestsPart, a: Omit<DoorNewcomer, 'twin'>): FieldValues =>
  ({
    ...guestFields(def, config, { name: a.name, organisation: a.organisation || null, email: null }, []),
    ...(config.companionsField && a.companions > 0 ? { [config.companionsField]: a.companions } : {}),
    [config.presentField!]: true,
  }) as FieldValues;

/** Ce qui change sur la fiche d'un invité ; `null` : rien. */
export function arrivalFields(config: GuestsPart, a: DoorArrival, withCompanions: boolean): FieldValues | null {
  const fields = { ...(a.already ? {} : { [config.presentField!]: true }), ...(withCompanions && config.companionsField && a.companions !== a.was ? { [config.companionsField]: a.companions } : {}) };
  return Object.keys(fields).length > 0 ? fields : null;
}
