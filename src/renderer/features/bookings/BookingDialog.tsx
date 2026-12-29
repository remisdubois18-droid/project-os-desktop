/**
 * Réserver, changer ou annuler une réservation (D-807). Ce qui est libre se lit dans la liste, pour les moments choisis. Une salle déjà prise ne se
 * réserve qu'après un second accord, une fois montré par qui elle l'est.
 */
import { useId, useState, type FormEvent } from 'react';
import { BOOKING_LABEL_MAX, dayOf, isWholeDays, lastDayOf, spanProblem, THING_KIND_LABELS, THING_KINDS, timeOf, wholeDays, type Span } from '../../../core/bookings';
import { BOOKING_RHYTHMS, BOOKING_SERIES_MAX, repeatedSpans, seriesProblem, spansForMeetings, type BookingRhythm, type MeetingPlace } from '../../../core/bookings/series';
import { bookingFor, bookingLine, datesText, spanText, thingText } from '../../../core/bookings/words';
import type { Booking, TakenSlot } from '../../../core/contracts/api/bookings';
import { addDays, formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { loadCalendarsFor } from '../../api/workcal';
import { askConfirm } from '../../components/confirm-dialog';
import { ReadFailed } from '../../components/query-state';
import { Button, FormField, Modal, Spinner } from '../../components/ui';
import { useBookingGestures, useThings } from './data';
import { ThingDialog } from './ThingDialog';

/** Ce que l'écran d'où l'on vient sait déjà. */
export interface BookingStart {
  thingId?: string;
  span?: Span;
  label?: string;
  /** Projet connu : il ne se choisit plus. */
  projectId?: string;
  item?: { id: string; ref: string; title: string };
  /** Pour une réunion : ses date et heures, et les réunions suivantes de sa série. La répétition est alors celle de la série. */
  meeting?: { here: Omit<MeetingPlace, 'id'> | null; next: MeetingPlace[] };
}

function draftOf(b: Booking | null, start: BookingStart) {
  const span = b ?? start.span ?? { startAt: `${toIsoDate(new Date())}T09:00`, endAt: `${toIsoDate(new Date())}T10:00` };
  const whole = isWholeDays(span);
  const project = b?.project;
  return {
    thingId: b?.thingId ?? start.thingId ?? '',
    whole,
    day: dayOf(span.startAt),
    endDay: whole ? lastDayOf(span) : dayOf(span.endAt),
    from: whole ? '09:00' : timeOf(span.startAt),
    to: whole ? '10:00' : timeOf(span.endAt),
    quantity: String(b?.quantity ?? 1),
    label: b?.label ?? start.label ?? '',
    projectId: project && project !== 'unknown' ? project.id : (start.projectId ?? ''),
    itemId: b?.itemId ?? start.item?.id ?? null,
    item: b?.item ?? start.item ?? null,
    rhythm: '' as '' | BookingRhythm,
    until: '',
    skipOff: true,
    withNext: false,
  };
}
type Draft = ReturnType<typeof draftOf>;
const spanOf = (d: Draft): Span => (d.whole ? (isIsoDate(d.day) && isIsoDate(d.endDay) ? wholeDays(d.day, d.endDay) : { startAt: '', endAt: '' }) : { startAt: `${d.day}T${d.from}`, endAt: `${d.endDay}T${d.to}` });

export function BookingDialog({ booking = null, start = {}, onClose, onOpen }: { booking?: Booking | null; start?: BookingStart; onClose(): void; onOpen?(projectId: string, itemId: string): void }) {
  const projects = useQuery(async () => (await call('projects.list', { status: ['active'] })).filter((p) => projectWritable(p)), [], () => false);
  const things = useThings();
  if (!projects.data || !things.data) {
    const failed = projects.error ? projects : things.error ? things : null;
    return (
      <Modal title="Réservation" onClose={onClose}>
        {failed ? <ReadFailed what="le matériel, les salles et les projets" error={failed.error!} onRetry={failed.reload} /> : <Spinner />}
      </Modal>
    );
  }
  if (booking && booking.may !== 'change') return <ReadOnlyBooking booking={booking} onClose={onClose} />;
  return <BookingForm booking={booking} start={start} projects={projects.data} things={things.data} onClose={onClose} onOpen={onOpen} />;
}

/** La fenêtre défile : l'avertissement, tout en bas, se montre dès qu'il arrive. */
const intoView = (el: HTMLElement | null): void => el?.scrollIntoView?.({ block: 'nearest' });

type Slot = Span & { itemId: string | null };
/** Toutes les dates à réserver en une fois, la première comprise ; vide : une seule réservation. */
function slotsOf(d: Draft, span: Span, start: BookingStart, calendar: Parameters<typeof repeatedSpans>[3]): Slot[] {
  const first = { ...span, itemId: d.itemId };
  if (start.meeting) return d.withNext && start.meeting.here ? [first, ...spansForMeetings(span, start.meeting.here, start.meeting.next)] : [];
  if (d.rhythm === '' || !isIsoDate(d.until)) return [];
  return repeatedSpans(span, d.rhythm, d.until, d.skipOff ? calendar : null).map((s) => ({ ...s, itemId: d.itemId }));
}

function ReadOnlyBooking({ booking: b, onClose }: { booking: Booking; onClose(): void }) {
  const gestures = useBookingGestures();
  const [error, setError] = useState<string | null>(null);
  const cancel = async () => {
    const message = b.project === 'unknown' ? 'Son projet n’est pas sur votre ordinateur. Vérifiez qu’il n’en a plus besoin.' : 'Son projet est fermé.';
    if (!(await askConfirm({ title: 'Annuler cette réservation ?', message: `${message} La salle ou le matériel sera de nouveau libre, et ce geste ne se défait pas.`, confirmLabel: 'Annuler la réservation', cancelLabel: 'Garder' }))) return;
    const refused = await gestures.cancel(b);
    if (refused === null) onClose();
    else setError(refused);
  };
  return (
    <Modal
      title={thingText(b.thingName, b.quantity)}
      onClose={onClose}
      footer={
        <>
          {b.may === 'cancel' && (
            <Button variant="ghost" onClick={() => void cancel()}>
              Annuler la réservation…
            </Button>
          )}
          <Button onClick={onClose}>Fermer</Button>
        </>
      }
    >
      <p>
        Réservé {spanText(b)} par {b.createdBy}
        {bookingFor(b) === b.createdBy ? '.' : ` : ${bookingFor(b)}.`}
      </p>
      <p className="muted">{b.project === 'unknown' ? (b.may === 'cancel' ? 'Son projet n’est pas sur cet ordinateur : elle ne se change plus, mais vous pouvez l’annuler.' : `Cette réservation est d’un projet que vous n’avez pas. Pour l’annuler, demandez à ${b.createdBy} ou à un administrateur de l’équipe.`) : b.may === 'cancel' ? 'Son projet est clôturé, archivé ou supprimé : elle ne se change plus.' : 'Vous ne pouvez pas modifier ce projet : sa réservation se lit seulement.'}</p>
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}

function BookingForm({ booking, start, projects, things: { things, inTeam }, onClose, onOpen }: { booking: Booking | null; start: BookingStart; projects: { id: string; name: string }[]; things: NonNullable<ReturnType<typeof useThings>['data']>; onClose(): void; onOpen?: ((projectId: string, itemId: string) => void) | undefined }) {
  const id = useId();
  const gestures = useBookingGestures();
  const [first] = useState(() => draftOf(booking, start));
  const [draft, setDraft] = useState(first);
  const [clash, setClash] = useState<{ others: Booking[]; free: number } | null>(null);
  const [taken, setTaken] = useState<{ dates: TakenSlot[]; total: number } | null>(null);
  const [error, setError] = useState<{ field: 'thing' | 'when' | 'repeat' | 'quantity' | 'save'; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const span = spanOf(draft);
  const problem = spanProblem(span);
  // Les jours de travail ne servent qu'à une répétition ; non lus, aucune date n'est sautée et la fenêtre le dit.
  const repeats = draft.rhythm !== '';
  const workdays = useQuery(async () => (repeats ? calendarFor(null, await loadCalendarsFor(draft.projectId || undefined)).calendar : null), [repeats, draft.projectId]);
  const calendar = workdays.data ?? null;
  const slots = problem || booking ? [] : slotsOf(draft, span, start, calendar);
  const skipped = repeats && draft.skipOff && slots.length > 0 && calendar ? repeatedSpans(span, draft.rhythm as BookingRhythm, dayOf(slots.at(-1)!.startAt), null).length - slots.length : 0;
  const badSlots = slots.length > 1 ? seriesProblem(slots) : null;
  const following = useQuery(async () => (booking?.seriesId ? (await call('bookings.list', { seriesId: booking.seriesId, from: booking.startAt })).filter((b) => b.startAt > booking.startAt) : []), [booking?.id]);
  const also = slots.slice(1).map((s) => ({ startAt: s.startAt, endAt: s.endAt }));
  const free = useQuery(() => (problem || badSlots ? Promise.resolve([]) : call('bookings.free', { ...span, ...(booking ? { except: booking.id } : {}), ...(also.length ? { also } : {}) })), [span.startAt, span.endAt, JSON.stringify(also)]);
  const freeOf = new Map((free.data ?? []).map((f) => [f.thingId, f.free]));
  const thing = things.find((t) => t.id === draft.thingId);
  // Retirée depuis, une salle reste à sa réservation ; elle ne se choisit plus pour une autre.
  const offered = things.filter((t) => !t.retired || t.id === booking?.thingId);
  const set = (next: Partial<Draft>) => {
    setDraft((d) => {
      const after = { ...d, ...next };
      // Un seul jour le reste quand on change le premier ; sinon la fin ne passe jamais avant le début.
      return (next.day !== undefined && d.endDay === d.day) || after.endDay < after.day ? { ...after, endDay: after.day } : after;
    });
    setClash(null);
    setTaken(null);
    setError(null);
  };
  const saying = (t: (typeof things)[number]): string => {
    const n = freeOf.get(t.id);
    const place = t.place ? `, ${t.place}` : '';
    if (n === undefined) return `${t.name}${place}`;
    return `${t.name}${place} (${t.count === 1 ? (n > 0 ? 'libre' : 'pas libre') : `${plural(n, 'libre', 'libres')} sur ${t.count}`})`;
  };
  const send = async (ifTaken: 'ask' | 'skip' | 'anyway') => {
    if (busy) return;
    if (!thing) return setError({ field: 'thing', text: 'Choisissez une salle ou un matériel.' });
    if (problem) return setError({ field: 'when', text: problem });
    const quantity = thing.count === 1 ? 1 : Number(draft.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > thing.count) return setError({ field: 'quantity', text: `Un nombre entier, de 1 à ${thing.count}.` });
    if (repeats && slots.length < 2) return setError({ field: 'repeat', text: isIsoDate(draft.until) ? 'Aucune autre date avant ce jour : choisissez une fin plus lointaine.' : 'Dites jusqu’à quand répéter.' });
    if (repeats && draft.skipOff && workdays.loading) return;
    if (badSlots) return setError({ field: 'repeat', text: badSlots });
    setBusy(true);
    try {
      if (slots.length > 1) {
        const many = await call('bookings.saveSeries', { thingId: thing.id, quantity, label: draft.label, projectId: draft.projectId || null, slots, ifTaken });
        if (many.saved) {
          gestures.toldSeries(many.saved, many.taken.length);
          onClose();
          return;
        }
        setTaken({ dates: many.taken, total: slots.length });
        setBusy(false);
        return;
      }
      const r = await call('bookings.save', { ...(booking ? { id: booking.id, rev: booking.rev } : {}), ...span, thingId: thing.id, quantity, label: draft.label, projectId: draft.projectId || null, itemId: draft.itemId, ...(ifTaken === 'anyway' ? { anyway: true } : {}) });
      if (r.saved) {
        gestures.told(r.saved, booking);
        onClose();
        return;
      }
      setClash({ others: r.clashes, free: r.free });
    } catch (e) {
      setError({ field: 'save', text: refusalText(toApiError(e)) });
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(clash !== null ? 'anyway' : taken === null ? 'ask' : taken.dates.length < taken.total ? 'skip' : 'anyway');
  };
  const cancel = async (series = false) => {
    if (!booking || busy) return;
    setBusy(true);
    const refused = await (series ? gestures.cancelSeries(booking) : gestures.cancel(booking));
    if (refused === null) return onClose();
    setError({ field: 'save', text: refused });
    setBusy(false);
  };
  const later = following.data?.length ?? 0;
  const leftFree = taken ? taken.total - taken.dates.length : 0;
  return (
    <Modal
      title={booking ? 'Modifier la réservation' : 'Réserver'}
      onClose={onClose}
      unsaved={JSON.stringify(draft) !== JSON.stringify(first)}
      footer={
        <>
          {booking && (
            <Button variant="ghost" disabled={busy} onClick={() => void cancel()}>
              Annuler la réservation
            </Button>
          )}
          {later > 0 && (
            <Button variant="ghost" disabled={busy} onClick={() => void cancel(true)}>
              {later === 1 ? 'Annuler aussi la suivante' : `Annuler aussi les ${later} suivantes`}
            </Button>
          )}
          <Button onClick={onClose}>Fermer</Button>
          {taken && taken.dates.length < taken.total && (
            <Button disabled={busy} onClick={() => void send('anyway')}>
              Réserver les {taken.total} quand même
            </Button>
          )}
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
            {clash ? (booking ? 'Enregistrer quand même' : 'Réserver quand même') : taken ? (leftFree > 0 ? `Réserver ${leftFree === 1 ? 'la date libre' : `les ${leftFree} dates libres`}` : 'Réserver quand même') : booking ? 'Enregistrer' : 'Réserver'}
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate data-testid="booking-form">
        {draft.item && (
          <p className="bookings-for">
            <span>
              Pour {draft.item.ref}, {draft.item.title}.
            </span>
            {onOpen && draft.projectId && (
              <Button size="sm" variant="ghost" onClick={() => onOpen(draft.projectId, draft.item!.id)}>
                Ouvrir la fiche
              </Button>
            )}
          </p>
        )}
        <label className="check">
          <input type="checkbox" checked={draft.whole} onChange={(e) => set({ whole: e.target.checked })} /> Toute la journée
        </label>
        <div className="bookings-when" data-whole={draft.whole || undefined}>
          <FormField label="Du" htmlFor={`${id}-day`}>
            <input id={`${id}-day`} type="date" value={draft.day} onChange={(e) => set({ day: e.target.value })} />
          </FormField>
          {!draft.whole && (
            <FormField label="Heure de début" htmlFor={`${id}-from`}>
              <input id={`${id}-from`} type="time" value={draft.from} onChange={(e) => set({ from: e.target.value })} />
            </FormField>
          )}
          <FormField label="Au" htmlFor={`${id}-endDay`}>
            <input id={`${id}-endDay`} type="date" min={draft.day} value={draft.endDay} onChange={(e) => set({ endDay: e.target.value })} />
          </FormField>
          {!draft.whole && (
            <FormField label="Heure de fin" htmlFor={`${id}-to`}>
              <input id={`${id}-to`} type="time" value={draft.to} onChange={(e) => set({ to: e.target.value })} />
            </FormField>
          )}
        </div>
        {error?.field === 'when' && <p role="alert">{error.text}</p>}
        {!booking && start.meeting && start.meeting.here && start.meeting.next.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={draft.withNext} onChange={(e) => set({ withNext: e.target.checked })} />{' '}
            {start.meeting.next.length === 1 ? 'Réserver aussi pour la réunion suivante de la série' : `Réserver aussi pour les ${start.meeting.next.length} réunions suivantes de la série`}, {start.meeting.next.length === 1 ? 'le' : 'jusqu’au'} {formatDateFr(start.meeting.next.at(-1)!.date)}
          </label>
        )}
        {!booking && !start.meeting && (
          <div className="bookings-pair">
            <FormField label="Répétition" htmlFor={`${id}-rhythm`}>
              <select id={`${id}-rhythm`} value={draft.rhythm} onChange={(e) => set({ rhythm: e.target.value as Draft['rhythm'], ...(draft.until === '' && isIsoDate(draft.day) ? { until: addDays(draft.day, 91) } : {}) })}>
                <option value="">Ne se répète pas</option>
                {BOOKING_RHYTHMS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </FormField>
            {repeats && (
              <FormField label="Jusqu’au" htmlFor={`${id}-until`}>
                <input id={`${id}-until`} type="date" min={draft.day} value={draft.until} onChange={(e) => set({ until: e.target.value })} />
              </FormField>
            )}
          </div>
        )}
        {repeats && (
          <label className="check">
            <input type="checkbox" checked={draft.skipOff} onChange={(e) => set({ skipOff: e.target.checked })} /> Sauter les jours non travaillés
          </label>
        )}
        {slots.length > 1 && !badSlots && (
          <p className="muted small" data-testid="booking-dates">
            {datesText(slots)}.{skipped > 0 ? ` ${plural(skipped, 'jour non travaillé sauté', 'jours non travaillés sautés')}.` : ''}
            {repeats && slots.length === BOOKING_SERIES_MAX ? ` ${BOOKING_SERIES_MAX} dates au plus en une fois.` : ''}
          </p>
        )}
        {repeats && draft.skipOff && workdays.failed && <p className="muted small">Jours de travail non lus : aucune date n’est sautée.</p>}
        {error?.field === 'repeat' && <p role="alert">{error.text}</p>}
        <div className="bookings-pair">
          <FormField label="Salle ou matériel" htmlFor={`${id}-thing`} required error={error?.field === 'thing' ? error.text : undefined}>
            <select id={`${id}-thing`} value={draft.thingId} onChange={(e) => set({ thingId: e.target.value })}>
              <option value="">Choisir…</option>
              {THING_KINDS.map((kind) => {
                const list = offered.filter((t) => t.kind === kind);
                return (
                  list.length > 0 && (
                    <optgroup key={kind} label={THING_KIND_LABELS[kind]}>
                      {list.map((t) => (
                        <option key={t.id} value={t.id}>
                          {saying(t)}
                        </option>
                      ))}
                    </optgroup>
                  )
                );
              })}
            </select>
          </FormField>
          {thing && thing.count > 1 && (
            <FormField label="Exemplaires" htmlFor={`${id}-quantity`} error={error?.field === 'quantity' ? error.text : undefined}>
              <input id={`${id}-quantity`} type="number" min={1} max={thing.count} step={1} value={draft.quantity} onChange={(e) => set({ quantity: e.target.value })} />
            </FormField>
          )}
        </div>
        {thing?.notes && <p className="muted small bookings-notes">{thing.notes}</p>}
        <p>
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            Ajouter une salle ou un matériel…
          </Button>
        </p>
        {start.projectId === undefined && (
          <FormField label="Projet (facultatif)" htmlFor={`${id}-project`}>
            <select id={`${id}-project`} value={draft.projectId} onChange={(e) => set({ projectId: e.target.value, itemId: null, item: null })}>
              <option value="">Aucun projet</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Motif (facultatif)" htmlFor={`${id}-label`} hint={inTeam ? 'Toute l’équipe lit cette réservation et son motif, même sans avoir le projet.' : undefined}>
          <input id={`${id}-label`} type="text" maxLength={BOOKING_LABEL_MAX} value={draft.label} onChange={(e) => set({ label: e.target.value })} />
        </FormField>
        {clash && thing && (
          <div className="bookings-clash" role="alert" data-testid="booking-clash" ref={intoView}>
            <p>
              <strong>{thing.count === 1 ? `« ${thing.name} » n’est pas libre à ce moment.` : `« ${thing.name} » : ${clash.free === 0 ? 'aucun n’est libre' : `${plural(clash.free, 'seul est libre', 'seulement sont libres')}`} à ce moment.`}</strong> Rien n’est enregistré.
            </p>
            <ul>
              {clash.others.map((o) => (
                <li key={o.id}>
                  {o.quantity > 1 ? `${o.quantity} exemplaires, ` : ''}
                  {bookingLine(o)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {taken && thing && (
          <div className="bookings-clash" role="alert" data-testid="booking-clash" ref={intoView}>
            <p>
              <strong>
                « {thing.name} » {thing.count === 1 ? 'n’est pas libre' : 'n’a pas assez d’exemplaires libres'} {taken.dates.length === taken.total ? `aux ${taken.total} dates` : `à ${plural(taken.dates.length, 'date', 'dates')} sur ${taken.total}`}.
              </strong>{' '}
              Rien n’est enregistré.
            </p>
            <ul>
              {taken.dates.map((t) => (
                <li key={t.startAt}>
                  {formatDateFr(dayOf(t.startAt))} : {t.clashes.map(bookingLine).join(' ; ')}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error?.field === 'save' && <p role="alert">{error.text}</p>}
      </form>
      {adding && <ThingDialog thing={null} onClose={() => setAdding(false)} onSaved={(t) => set({ thingId: t.id })} />}
    </Modal>
  );
}

/** Ce que la fenêtre propose pour un jour, puis pour les dates d’un élément. */
export const morningOf = (day: string): Span => ({ startAt: `${day}T09:00`, endAt: `${day}T10:00` });
export const daysOf = (from: string, to: string | null): Span => wholeDays(from, to !== null && to >= from && to <= addDays(from, 365) ? to : from);
