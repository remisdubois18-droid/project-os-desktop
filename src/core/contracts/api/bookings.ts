/**
 * CONTRAT DE MODULE « bookings » (D-806 à D-808 ; UC-16, UC-18) : le matériel et les salles communs à tous les projets, et leurs réservations.
 * Rien ici ne décrit un objet reçu d'une commande (numéro de série, garantie, détenteur) : `materialId` y renvoie, quand il y en a un.
 */
import { z } from 'zod';
import { BOOKING_LABEL_MAX, isMoment, THING_COUNT_MAX, THING_KINDS, THING_NAME_MAX, THING_NOTES_MAX, THING_PLACE_MAX, type ThingKind } from '../../bookings';
import { idSchema, revSchema, type ModuleApi } from './common';

export interface SharedThing {
  id: string;
  name: string;
  kind: ThingKind;
  place: string;
  /** Exemplaires réservables en même temps ; 1 pour une salle. */
  count: number;
  notes: string;
  materialId: string | null;
  /** Retiré : il ne se réserve plus, ses réservations restent lisibles. */
  retired: boolean;
  /** Réservations qui ne sont pas finies. */
  upcoming: number;
  rev: number;
}

export interface Booking {
  id: string;
  thingId: string;
  thingName: string;
  thingKind: ThingKind;
  startAt: string;
  endAt: string;
  quantity: number;
  label: string;
  /** `null` : sans projet. `unknown` : projet d'un autre membre de l'équipe, absent de cet ordinateur. */
  project: { id: string; name: string; code: string | null } | 'unknown' | null;
  item: { id: string; ref: string; title: string } | null;
  /** Lien tel qu'il est gardé, même si l'élément est à la corbeille : à renvoyer tel quel. */
  itemId: string | null;
  createdBy: string;
  /** `cancel` : son projet est absent, supprimé ou clôturé, elle s'annule seulement. `null` : elle se lit. */
  may: 'change' | 'cancel' | null;
  /** Il en faudrait plus que ce qui existe pendant une partie de cette réservation. */
  clash: boolean;
  rev: number;
}

export interface ThingFree {
  thingId: string;
  free: number;
}

const moment = z.string().refine(isMoment, 'Moment attendu au format AAAA-MM-JJTHH:MM.');
const count = z.number().int('Un nombre entier.').min(1, 'Au moins 1.').max(THING_COUNT_MAX, `${THING_COUNT_MAX} au plus.`);
const thing = {
  name: z.string().trim().min(1, 'Donnez un nom.').max(THING_NAME_MAX, `Un nom a ${THING_NAME_MAX} signes au plus.`),
  kind: z.enum(THING_KINDS),
  place: z.string().trim().max(THING_PLACE_MAX, `${THING_PLACE_MAX} signes au plus.`),
  count,
  notes: z.string().trim().max(THING_NOTES_MAX, `${THING_NOTES_MAX} signes au plus.`),
};

export const bookingsParams = {
  'bookings.things': z.strictObject({ includeRetired: z.boolean().optional() }),
  'bookings.addThing': z.strictObject({ ...thing, materialId: idSchema.nullable().optional() }),
  'bookings.updateThing': z.strictObject({ id: idSchema, ...thing, rev: revSchema }),
  /** Retire de la liste, ou remet : rien n'est effacé. */
  'bookings.retireThing': z.strictObject({ id: idSchema, retired: z.boolean() }),
  /** Réservations qui touchent la période  ; sans `from` ou sans `to`, sans limite de ce côté. */
  'bookings.list': z.strictObject({ from: moment.optional(), to: moment.optional(), projectId: idSchema.optional(), itemId: idSchema.optional() }),
  /** Exemplaires libres pendant toute la période, pour chaque chose réservable ; `except` : la réservation que l'on modifie. */
  'bookings.free': z.strictObject({ startAt: moment, endAt: moment, except: idSchema.optional() }),
  /** Crée (sans `id`) ou change une réservation. Prise ailleurs au même moment, rien n'est écrit et `clashes` dit par qui, sauf si `anyway`. */
  'bookings.save': z.strictObject({
    id: idSchema.optional(),
    rev: revSchema.optional(),
    thingId: idSchema,
    startAt: moment,
    endAt: moment,
    quantity: count,
    label: z.string().trim().max(BOOKING_LABEL_MAX, `${BOOKING_LABEL_MAX} signes au plus.`),
    projectId: idSchema.nullable(),
    itemId: idSchema.nullable(),
    anyway: z.boolean().optional(),
    /** Remet une réservation telle qu'elle était, après « Annuler ». */
    restoring: z.boolean().optional(),
  }),
  'bookings.cancel': z.strictObject({ id: idSchema }),
};

export interface BookingsResults {
  'bookings.things': { things: SharedThing[]; inTeam: boolean };
  'bookings.addThing': SharedThing;
  'bookings.updateThing': SharedThing;
  'bookings.retireThing': SharedThing;
  'bookings.list': Booking[];
  'bookings.free': ThingFree[];
  'bookings.save': { saved: Booking; clashes: [] } | { saved: null; clashes: Booking[]; free: number };
  'bookings.cancel': Booking;
}

export type BookingsApi = ModuleApi<typeof bookingsParams, BookingsResults>;
