/** Lectures et gestes des réservations, partagés par la rubrique, l'onglet du projet, la fiche d'un élément et la réunion. */
import type { Booking } from '../../../core/contracts/api/bookings';
import { bookingFor, datesText, spanText, thingText } from '../../../core/bookings/words';
import { toIsoDate } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { call, toApiError, withBatch, type CallFn } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';

/** L'instant présent, écrit comme un moment de réservation. */
export function nowMoment(): string {
  const now = new Date();
  return `${toIsoDate(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const useThings = () => useQuery(() => call('bookings.things', { includeRetired: true }), []);

export const bookingName = (b: Booking): string => `${thingText(b.thingName, b.quantity)}, ${spanText(b)}, ${bookingFor(b)}${b.clash ? ', conflit' : ''}`;

/** Remet une réservation telle qu'elle était : elle était acceptée, un conflit n'arrête pas ce retour. */
export const saveAgain = (b: Booking, now?: { id: string; rev: number }, by: CallFn = call) =>
  by('bookings.save', { ...now, thingId: b.thingId, startAt: b.startAt, endAt: b.endAt, quantity: b.quantity, label: b.label, projectId: b.project !== null && b.project !== 'unknown' ? b.project.id : null, itemId: b.itemId, restoring: true, seriesId: b.seriesId, ...(now ? {} : { cancelledId: b.id }) });

export function useBookingGestures() {
  const toast = useToast();
  const undo = (run: () => Promise<unknown>) => ({ actions: [{ label: 'Annuler', run: () => void run().catch((e: unknown) => toast.error('Rien n’a été annulé.', [refusalText(toApiError(e))])) }] });
  return {
    /** Dit une réservation enregistrée ; `before` : ce qu'elle était. */
    told: (saved: Booking, before: Booking | null) =>
      toast.success(`${before ? 'Réservation changée' : 'Réservé'} : ${thingText(saved.thingName, saved.quantity)}, ${spanText(saved)}.`, undo(() => (before ? saveAgain(before, { id: saved.id, rev: saved.rev }) : call('bookings.cancel', { id: saved.id })))),
    /** Dit des réservations faites en une fois (D-820) ; `left` : dates prises, laissées de côté. */
    toldSeries: (saved: readonly Booking[], left: number) =>
      toast.success(`Réservé : ${thingText(saved[0]!.thingName, saved[0]!.quantity)}, ${datesText(saved)}.${left > 0 ? ` ${plural(left, 'date déjà prise est laissée', 'dates déjà prises sont laissées')} de côté.` : ''}`, undo(() => call('bookings.cancelSeries', { id: saved[0]!.id }))),
    /** Annule une réservation et les suivantes de sa série. Rend la raison d'un refus, ou `null`. */
    cancelSeries: async (b: Booking): Promise<string | null> => {
      try {
        const was = await call('bookings.cancelSeries', { id: b.id });
        const canReturn = was.every((w) => w.may === 'change');
        toast.success(`${plural(was.length, 'réservation annulée', 'réservations annulées')} : ${b.thingName}, ${datesText(was)}.`, canReturn ? undo(() => withBatch(async (by) => { for (const w of was) await saveAgain(w, undefined, by); })) : undefined);
        return null;
      } catch (e) {
        return refusalText(toApiError(e));
      }
    },
    /** Rend la raison d'un refus, ou `null`. */
    cancel: async (b: Booking): Promise<string | null> => {
      try {
        const was = await call('bookings.cancel', { id: b.id });
        // Celle d'un projet absent ou fermé ne se remet pas : la fenêtre l'a dit.
        toast.success(`Réservation annulée : ${thingText(was.thingName, was.quantity)}, ${spanText(was)}.`, was.may === 'change' ? undo(() => saveAgain(was)) : undefined);
        return null;
      } catch (e) {
        return refusalText(toApiError(e));
      }
    },
    retire: async (id: string, name: string, retired: boolean): Promise<void> => {
      try {
        await call('bookings.retireThing', { id, retired });
        toast.success(`« ${name} » ${retired ? 'n’est plus dans la liste' : 'est de nouveau dans la liste'}.`, undo(() => call('bookings.retireThing', { id, retired: !retired })));
      } catch (e) {
        toast.error('Rien n’a changé.', [refusalText(toApiError(e))]);
      }
    },
  };
}
