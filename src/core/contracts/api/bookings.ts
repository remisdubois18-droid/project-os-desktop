/**
 * CONTRAT DE MODULE « bookings » (D-806 à D-808 ; UC-16, UC-18) : le matériel et les salles communs à tous les projets, et leurs réservations.
 * Rien ici ne décrit un objet reçu d'une commande (numéro de série, garantie, détenteur) : `materialId` y renvoie, quand il y en a un.
 */
import { z } from 'zod';
import { BOOKING_LABEL_MAX, isMoment, THING_COUNT_MAX, THING_KINDS, THING_NAME_MAX, THING_NOTES_MAX, THING_PLACE_MAX, type ThingKind } from '../../bookings';
import { BOOKING_SERIES_MAX } from '../../bookings/series';
import type { SharedHistory } from '../../team/history';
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
  /** Vrai si c'est la personne de cet ordinateur qui a réservé (par son identité stable, pas par le nom affiché). */
  mine: boolean;
  /** Commun aux réservations faites en une fois (D-820) ; `null` : faite seule. */
  seriesId: string | null;
  /** `cancel` : son projet est absent, supprimé ou clôturé, elle s'annule seulement. `null` : elle se lit. */
  may: 'change' | 'cancel' | null;
  /** Il en faudrait plus que ce qui existe pendant une partie de cette réservation. */
  clash: boolean;
  rev: number;
}

/** Une date déjà prise parmi celles que l'on réserve en une fois. */
export interface TakenSlot {
  startAt: string;
  endAt: string;
  free: number;
  clashes: Booking[];
}

/** Une réservation à venir en conflit, avec celles qui la gênent (D-822). */
export interface BookingClash {
  booking: Booking;
  others: Booking[];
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
  /** Qui a ajouté, réservé, déplacé ou annulé quoi, et quand ; dans une équipe, les gestes de tous ses membres (D-1041). */
  'bookings.history': z.strictObject({}),
  'bookings.addThing': z.strictObject({ ...thing, materialId: idSchema.nullable().optional() }),
  'bookings.updateThing': z.strictObject({ id: idSchema, ...thing, rev: revSchema }),
  /** Retire de la liste, ou remet : rien n'est effacé. */
  'bookings.retireThing': z.strictObject({ id: idSchema, retired: z.boolean() }),
  /** Réservations qui touchent la période  ; sans `from` ou sans `to`, sans limite de ce côté. */
  'bookings.list': z.strictObject({ from: moment.optional(), to: moment.optional(), projectId: idSchema.optional(), itemId: idSchema.optional(), seriesId: idSchema.optional() }),
  /**
   * Exemplaires libres pendant toute la période, pour chaque chose réservable ; `except` : la réservation que l'on modifie ; `also` : les autres dates
   * réservées en une fois, le nombre rendu étant alors le plus petit.
   */
  'bookings.free': z.strictObject({ startAt: moment, endAt: moment, except: idSchema.optional(), also: z.array(z.strictObject({ startAt: moment, endAt: moment })).max(BOOKING_SERIES_MAX).optional() }),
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
    /** Avec `restoring` seulement : la série où elle était. */
    seriesId: idSchema.nullable().optional(),
    /** Avec `restoring` seulement : la réservation annulée que l'on remet, qui reste à la personne qui l'avait faite. */
    cancelledId: idSchema.optional(),
  }),
  /**
   * Réserve plusieurs dates en une fois (D-820) : toutes, ou aucune. Si des dates sont prises, `ask` n'écrit rien et les rend, `skip` réserve les autres,
   * `anyway` réserve tout.
   */
  'bookings.saveSeries': z.strictObject({
    thingId: idSchema,
    quantity: count,
    label: z.string().trim().max(BOOKING_LABEL_MAX, `${BOOKING_LABEL_MAX} signes au plus.`),
    projectId: idSchema.nullable(),
    slots: z
      .array(z.strictObject({ startAt: moment, endAt: moment, itemId: idSchema.nullable() }))
      .min(2, 'Choisissez au moins deux dates.')
      .max(BOOKING_SERIES_MAX, `${BOOKING_SERIES_MAX} réservations au plus en une fois.`),
    ifTaken: z.enum(['ask', 'skip', 'anyway']),
  }),
  'bookings.cancel': z.strictObject({ id: idSchema }),
  /** Annule cette réservation et les suivantes de sa série. */
  'bookings.cancelSeries': z.strictObject({ id: idSchema }),
  /** Réservations à venir de la personne qui sont en conflit (D-822) ; hors d'une équipe, toutes sont les siennes. */
  'bookings.conflicts': z.strictObject({}),
  /** Réservations que cet ordinateur vient de déplacer avec leur réunion (D-821) ; chacune n'est rendue qu'une fois. */
  'bookings.takeMoved': z.strictObject({}),
  /** Réservations que cet ordinateur vient d'annuler avec leur réunion (D-821) ; chacune n'est rendue qu'une fois. */
  'bookings.takeReleased': z.strictObject({}),
  /** Avis des réservations de la personne d'ici annulées par un autre membre, pas encore écartés (EQ-6). */
  'bookings.cancelledForMe': z.strictObject({}),
  /** « J'ai vu » un avis d'annulation : il s'efface pour tous. */
  'bookings.dismissCancelNotice': z.strictObject({ id: idSchema }),
  /** Réservations à venir de la personne d'ici dont la salle ou le matériel a été retiré de la liste (EQ-8). */
  'bookings.inRetired': z.strictObject({}),
  /** Réservations à venir de la personne, faites avant l'équipe, que ses collègues ne voient pas alors qu'ils voient la salle (D-1210). */
  'bookings.hiddenFromTeam': z.strictObject({}),
  /** Les montre à toute l'équipe ; `busy` : « Occupé » remplace leur motif. */
  'bookings.showToTeam': z.strictObject({ busy: z.boolean() }),
};

export interface BookingsResults {
  'bookings.history': SharedHistory;
  'bookings.things': { things: SharedThing[]; inTeam: boolean };
  'bookings.addThing': SharedThing;
  'bookings.updateThing': SharedThing;
  'bookings.retireThing': SharedThing;
  'bookings.list': Booking[];
  'bookings.free': ThingFree[];
  'bookings.save': { saved: Booking; clashes: [] } | { saved: null; clashes: Booking[]; free: number };
  'bookings.saveSeries': { saved: Booking[]; taken: TakenSlot[] } | { saved: null; taken: TakenSlot[] };
  'bookings.cancel': Booking;
  'bookings.cancelSeries': Booking[];
  'bookings.conflicts': BookingClash[];
  'bookings.takeMoved': Booking[];
  'bookings.takeReleased': Booking[];
  'bookings.cancelledForMe': { id: string; title: string; when: string; byName: string }[];
  'bookings.dismissCancelNotice': void;
  'bookings.inRetired': Booking[];
  'bookings.hiddenFromTeam': Booking[];
  'bookings.showToTeam': Booking[];
}

export type BookingsApi = ModuleApi<typeof bookingsParams, BookingsResults>;
