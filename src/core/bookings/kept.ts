/** Réservations qui restent quand leur élément part à la corbeille (D-1384) : la règle ne change pas (D-807, D-821), elle se dit avant le geste. */
import type { Booking } from '../contracts/api/bookings';
import { datesText, spanText, thingText } from './words';

/** `coming` : réservations pas encore finies du projet, dans l'ordre des dates. */
export function keptBookingsText(coming: readonly Booking[], itemIds: readonly string[]): string | null {
  const kept = coming.filter((b) => b.itemId !== null && itemIds.includes(b.itemId));
  const [first] = kept;
  if (!first) return null;
  const where = 'dans la rubrique « Matériel et salles »';
  if (kept.length === 1) return `La réservation de « ${thingText(first.thingName, first.quantity)} », ${spanText(first)}, reste après la suppression. Pour la libérer, annulez-la ${where}.`;
  const names = [...new Set(kept.map((b) => `« ${b.thingName} »`))];
  const said = names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ');
  return `${kept.length} réservations restent après la suppression : ${said}, ${datesText(kept)}. Pour les libérer, annulez-les ${where}.`;
}
