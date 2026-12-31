/** Rubrique « Matériel et salles » du Portefeuille (D-806, D-807 ; UC-16, UC-18) : ce qui se partage entre tous les projets, et qui l'a réservé. */
import { useMemo, useState } from 'react';
import { dayOf, type ThingKind } from '../../../core/bookings';
import type { Booking, SharedThing } from '../../../core/contracts/api/bookings';
import { shiftWeeks, weekOf, weekTitle } from '../../../core/domain/calendar-weeks';
import { toIsoDate } from '../../../core/domain/dates';
import { searchFold } from '../../../core/domain/search-text';
import { plural } from '../../../core/domain/text';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { LiveTitle } from '../../components/live-title';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { SharedHistoryButton } from '../../components/shared-history';
import { useAsked } from '../../components/use-asked';
import { readBookingAnchor, sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { BookingDialog, morningOf, type BookingStart } from './BookingDialog';
import { BookingsPlan, weekSpan } from './BookingsPlan';
import { nowMoment, useBookingGestures, useThings } from './data';
import { ShowToTeam } from './ShowToTeam';
import { ThingDialog } from './ThingDialog';

/** La semaine et les filtres restent en place tant que l'application est ouverte. */
let remembered: { monday: string | null; kind: '' | ThingKind; text: string; retired: boolean } = { monday: null, kind: '', text: '', retired: false };

export function BookingsPage() {
  const { navigate, route } = useNavigation();
  const gestures = useBookingGestures();
  const [shown, setShown] = useState(remembered);
  const change = (next: Partial<typeof remembered>) => {
    remembered = { ...shown, ...next };
    setShown(remembered);
  };
  const [form, setForm] = useState<{ booking: Booking | null; start: BookingStart } | null>(null);
  const [editing, setEditing] = useState<{ thing: SharedThing | null } | null>(null);
  const today = toIsoDate(new Date());
  const monday = shown.monday ?? weekOf(today).monday;
  const { days } = weekOf(monday);
  const span = weekSpan(days);
  const q = useThings();
  const week = useQuery(async () => ({ monday, bookings: await call('bookings.list', { from: span.startAt, to: span.endAt }) }), [monday]);
  const ahead = useQuery(async () => (await call('bookings.list', { from: nowMoment() })).filter((b) => b.clash), []);

  const bookings = week.data?.monday === monday ? week.data.bookings : [];
  // Salle ou matériel trouvé par la recherche (D-831) : ses filtres s'effacent, sa ligne vient à l'écran et se voit.
  const asked = useMemo(() => {
    const id = sectionAnchorOf(route, 'bookings');
    return id === null || readBookingAnchor(id) ? null : { id };
  }, [route]);
  // Réservation trouvée par son motif (D-1380) : sa semaine s'affiche, puis sa fiche s'ouvre.
  const slot = useMemo(() => readBookingAnchor(sectionAnchorOf(route, 'bookings')), [route]);
  useAsked(slot, true, ({ day }) => change({ monday: weekOf(day).monday, kind: '', text: '' }));
  useAsked(slot, slot !== null && week.data?.monday === weekOf(slot.day).monday, ({ id }) => {
    const booking = week.data?.bookings.find((b) => b.id === id);
    if (booking) setForm({ booking, start: {} });
  });
  const [found, setFound] = useState<{ id: string } | null>(null);
  useAsked(asked, q.data !== undefined, (a) => {
    const thing = q.data?.things.find((t) => t.id === a.id);
    if (!thing) return;
    change({ kind: '', text: '', retired: shown.retired || thing.retired });
    setFound(a);
  });
  useAsked(found, true, ({ id }) => {
    const line = document.querySelector<HTMLElement>(`.bookings-plan [data-thing-id="${CSS.escape(id)}"]`);
    line?.scrollIntoView({ block: 'center' });
    line?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  });

  const booked = new Set(bookings.map((b) => b.thingId));
  const all = q.data?.things ?? [];
  const words = searchFold(shown.text).split(/\s+/).filter(Boolean);
  const things = all.filter((t) => {
    // Retirée de la liste, une salle garde sa ligne les semaines où elle est encore réservée.
    if (t.retired && !shown.retired && !booked.has(t.id)) return false;
    if (shown.kind !== '' && t.kind !== shown.kind) return false;
    const text = searchFold(`${t.name} ${t.place}`);
    return words.every((w) => text.includes(w));
  });
  const retired = all.filter((t) => t.retired).length;
  const conflicts = ahead.data ?? [];
  const add = (
    <Button variant={all.length === 0 ? 'primary' : 'secondary'} onClick={() => setEditing({ thing: null })}>
      Ajouter une salle ou un matériel…
    </Button>
  );

  const retire = async (t: SharedThing) => {
    if (!t.retired && t.upcoming > 0) {
      const sure = await askConfirm({ title: `Retirer « ${t.name} » ?`, message: `${plural(t.upcoming, 'réservation à venir reste en place', 'réservations à venir restent en place')}. Personne ne pourra plus en ajouter.`, confirmLabel: 'Retirer de la liste', cancelLabel: 'Garder' });
      if (!sure) return;
    }
    await gestures.retire(t.id, t.name, !t.retired);
  };

  return (
    <div className="page bookings-page">
      <header className="page-header">
        <div>
          <h1>Matériel et salles</h1>
          <p className="muted">Ce que vos projets se partagent, et qui l’a réservé.</p>
          {/* À part : la phrase de la page se cache dans une fenêtre basse, pas celle-ci. */}
          {q.data?.inTeam && <p className="muted">Ce qui s’ajoute ici est vu de toute l’équipe.</p>}
        </div>
        {all.length > 0 && (
          <div className="page-header-actions">
            <SharedHistoryButton title="Journal du matériel et des salles" read={() => call('bookings.history', {})} inTeam={q.data?.inTeam ?? false} />
            {add}
            <Button variant="primary" onClick={() => setForm({ booking: null, start: days.includes(today) ? {} : { span: morningOf(monday) } })}>
              Réserver…
            </Button>
          </div>
        )}
      </header>
      <ErrorBanner error={q.error ?? week.error} />
      {q.loading && !q.data && <Spinner />}
      {q.data && all.length === 0 && (
        <EmptyState title="Aucune salle, aucun matériel" action={add}>
          Ajoutez une salle de réunion, un véhicule ou un vidéoprojecteur : tous vos projets pourront le réserver, à l’heure ou à la journée.
        </EmptyState>
      )}
      {all.length > 0 && (
        <>
          <div className="view-toolbar">
            <Button size="sm" aria-label="Semaine précédente" onClick={() => change({ monday: shiftWeeks(monday, -1) })}>
              ‹
            </Button>
            <Button size="sm" onClick={() => change({ monday: null })}>
              Aujourd’hui
            </Button>
            <Button size="sm" aria-label="Semaine suivante" onClick={() => change({ monday: shiftWeeks(monday, 1) })}>
              ›
            </Button>
            <LiveTitle as="strong">{weekTitle(monday)}</LiveTitle>
            <select aria-label="Sorte" value={shown.kind} onChange={(e) => change({ kind: e.target.value as '' | ThingKind })}>
              <option value="">Salles et matériel</option>
              <option value="room">Salles</option>
              <option value="equipment">Matériel</option>
            </select>
            <input type="search" aria-label="Rechercher" placeholder="Rechercher" value={shown.text} onChange={(e) => change({ text: e.target.value })} />
            {retired > 0 && (
              <label className="check">
                <input type="checkbox" checked={shown.retired} onChange={(e) => change({ retired: e.target.checked })} /> Montrer ce qui est retiré
              </label>
            )}
          </div>
          {q.data?.inTeam && <ShowToTeam />}
          {conflicts.length > 0 && (
            <p className="bookings-warning" role="status">
              {plural(conflicts.length, 'réservation à venir est en conflit', 'réservations à venir sont en conflit')}.{' '}
              <Button size="sm" onClick={() => change({ monday: weekOf(dayOf(conflicts[0]!.startAt)).monday, kind: '', text: '' })}>
                Voir la première
              </Button>
            </p>
          )}
          {things.length === 0 ? (
            <p className="muted">{shown.kind !== '' || words.length > 0 ? 'Rien ne correspond à ces filtres.' : 'Tout est retiré de la liste.'}</p>
          ) : (
            <BookingsPlan
              things={things}
              found={found?.id ?? null}
              bookings={bookings}
              days={days}
              today={today}
              onBook={(thingId, day) => setForm({ booking: null, start: { thingId, ...(day !== null ? { span: morningOf(day) } : days.includes(today) ? {} : { span: morningOf(monday) }) } })}
              onOpen={(booking) => setForm({ booking, start: {} })}
              onEdit={(thing) => setEditing({ thing })}
              onRetire={(t) => void retire(t)}
            />
          )}
        </>
      )}
      {form && <BookingDialog booking={form.booking} start={form.start} onClose={() => setForm(null)} onOpen={(projectId, itemId) => navigate({ kind: 'project', projectId, itemId })} />}
      {editing && <ThingDialog thing={editing.thing} onClose={() => setEditing(null)} />}
    </div>
  );
}
