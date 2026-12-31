/** Gestes communs à la rubrique « Matériel et salles », aux rappels et aux questions de suppression. */
import type { Booking } from '../../core/contracts/api/bookings';
import { toIsoDate } from '../../core/domain/dates';
import { call, type CallFn } from './client';

/** L'instant présent, écrit comme un moment de réservation. */
export function nowMoment(): string {
  const now = new Date();
  return `${toIsoDate(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** Remet une réservation telle qu'elle était : elle était acceptée, un conflit n'arrête pas ce retour. */
export const saveAgain = (b: Booking, now?: { id: string; rev: number }, by: CallFn = call) =>
  by('bookings.save', { ...now, thingId: b.thingId, startAt: b.startAt, endAt: b.endAt, quantity: b.quantity, label: b.label, projectId: b.project !== null && b.project !== 'unknown' ? b.project.id : null, itemId: b.itemId, restoring: true, seriesId: b.seriesId, ...(now ? {} : { cancelledId: b.id }) });
