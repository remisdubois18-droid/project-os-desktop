/** Semaine des salles et du matériel : une ligne par chose, une colonne par jour, ses réservations dans l'ordre des heures (D-807). */
import { dayOf, lastDayOf, wholeDays } from '../../../core/bookings';
import { bookingFor, dayPart } from '../../../core/bookings/words';
import type { Booking, SharedThing } from '../../../core/contracts/api/bookings';
import { weekdayIndex } from '../../../core/domain/calendar-weeks';
import { formatDateFr } from '../../../core/domain/dates';
import type { SortColumns } from '../../../core/domain/table-sort';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { bookingName } from './data';

const DAYS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

/** Seul le nom se compare : les autres colonnes sont des jours (D-1543). */
const SORTS: SortColumns<SharedThing> = { name: { value: (t) => t.name } };

export function BookingsPlan({ things, found, bookings, days, today, onBook, onOpen, onEdit, onRetire }: { things: readonly SharedThing[]; /** Ligne demandée par la recherche. */ found: string | null; bookings: readonly Booking[]; days: readonly string[]; today: string; onBook(thingId: string, day: string | null): void; onOpen(b: Booking): void; onEdit(t: SharedThing): void; onRetire(t: SharedThing): void }) {
  const sort = useTableSort('bookings-plan', things, SORTS);
  const of = (thingId: string, day: string) => bookings.filter((b) => b.thingId === thingId && dayOf(b.startAt) <= day && lastDayOf(b) >= day);
  return (
    <div className="table-wrap bookings-plan" data-testid="bookings-plan">
      <table className="table" aria-label="Réservations de la semaine">
        <thead>
          <tr>
            <SortTh by={sort} id="name">Salle ou matériel</SortTh>
            {days.map((day) => (
              <th key={day} scope="col" className={day === today ? 'is-today' : undefined} aria-current={day === today ? 'date' : undefined}>
                {DAYS[weekdayIndex(day)]} {formatDateFr(day).slice(0, 5)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((t) => (
            <tr key={t.id} data-thing={t.name} data-thing-id={t.id} className={t.id === found ? 'is-found' : undefined}>
              <th scope="row">
                <div className="bookings-thing">
                  <span>
                    {t.name}
                    <small>{[t.retired ? 'Retiré de la liste' : '', t.count > 1 ? `${t.count} exemplaires` : '', t.place].filter(Boolean).join(' · ')}</small>
                  </span>
                  <MenuButton
                    bare
                    floating
                    size="sm"
                    label={<Sign kind="more" />}
                    ariaLabel={`Gestes de « ${t.name} »`}
                    entries={[
                      ...(t.retired ? [] : [{ key: 'book', label: 'Réserver…', onSelect: () => onBook(t.id, null) }]),
                      { key: 'edit', label: 'Modifier la fiche…', onSelect: () => onEdit(t) },
                      { key: 'retire', label: t.retired ? 'Remettre dans la liste' : 'Retirer de la liste', separatorBefore: true, onSelect: () => onRetire(t) },
                    ]}
                  />
                </div>
              </th>
              {days.map((day) => (
                // Un clic dans une case vide réserve ce jour-là ; au clavier, « Réserver… » du menu de la ligne fait de même.
                <td key={day} className={day === today ? 'is-today' : undefined} onClick={(e) => !t.retired && e.target === e.currentTarget && onBook(t.id, day)}>
                  {of(t.id, day).map((b) => (
                    <button key={b.id} type="button" className={`bookings-slot${b.clash ? ' is-clash' : ''}${b.project === 'unknown' ? ' is-other' : ''}`} title={bookingName(b)} onClick={() => onOpen(b)}>
                      <b>
                        {b.clash && <Sign kind="warning" />}
                        {slotTime(b, day)}
                      </b>
                      <span>{bookingFor(b)}</span>
                      <span className="sr-only">{`, ${bookingName(b)}`}</span>
                    </button>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Heures d'une réservation dans la case d'un jour. */
const slotTime = (b: Booking, day: string) => `${dayPart(b, day)}${b.quantity > 1 ? ` (${b.quantity})` : ''}`;

/** Période lue pour une semaine affichée. */
export const weekSpan = (days: readonly string[]) => wholeDays(days[0]!, days[days.length - 1]!);
