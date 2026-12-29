/** Geste commun à la rubrique « Matériel et salles » et aux rappels. */
import type { Booking } from '../../core/contracts/api/bookings';
import { call, type CallFn } from './client';

/** Remet une réservation telle qu'elle était : elle était acceptée, un conflit n'arrête pas ce retour. */
export const saveAgain = (b: Booking, now?: { id: string; rev: number }, by: CallFn = call) =>
  by('bookings.save', { ...now, thingId: b.thingId, startAt: b.startAt, endAt: b.endAt, quantity: b.quantity, label: b.label, projectId: b.project !== null && b.project !== 'unknown' ? b.project.id : null, itemId: b.itemId, restoring: true, seriesId: b.seriesId, ...(now ? {} : { cancelledId: b.id }) });
