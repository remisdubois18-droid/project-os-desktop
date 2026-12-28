/**
 * Réserver, changer ou annuler une réservation (D-807). Ce qui est libre se lit dans la liste, pour les moments choisis. Une salle déjà prise ne se
 * réserve qu'après un second accord, une fois montré par qui elle l'est.
 */
import { useId, useState, type FormEvent } from 'react';
import { BOOKING_LABEL_MAX, dayOf, isWholeDays, lastDayOf, spanProblem, THING_KIND_LABELS, THING_KINDS, timeOf, wholeDays, type Span } from '../../../core/bookings';
import { bookingFor, bookingLine, spanText, thingText } from '../../../core/bookings/words';
import type { Booking } from '../../../core/contracts/api/bookings';
import { addDays, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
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
  const [error, setError] = useState<{ field: 'thing' | 'when' | 'quantity' | 'save'; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const span = spanOf(draft);
  const problem = spanProblem(span);
  const free = useQuery(() => (problem ? Promise.resolve([]) : call('bookings.free', { ...span, ...(booking ? { except: booking.id } : {}) })), [span.startAt, span.endAt]);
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
    setError(null);
  };
  const saying = (t: (typeof things)[number]): string => {
    const n = freeOf.get(t.id);
    const place = t.place ? `, ${t.place}` : '';
    if (n === undefined) return `${t.name}${place}`;
    return `${t.name}${place} (${t.count === 1 ? (n > 0 ? 'libre' : 'pas libre') : `${plural(n, 'libre', 'libres')} sur ${t.count}`})`;
  };
  const send = async (anyway: boolean) => {
    if (busy) return;
    if (!thing) return setError({ field: 'thing', text: 'Choisissez une salle ou un matériel.' });
    if (problem) return setError({ field: 'when', text: problem });
    const quantity = thing.count === 1 ? 1 : Number(draft.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > thing.count) return setError({ field: 'quantity', text: `Un nombre entier, de 1 à ${thing.count}.` });
    setBusy(true);
    try {
      const r = await call('bookings.save', { ...(booking ? { id: booking.id, rev: booking.rev } : {}), ...span, thingId: thing.id, quantity, label: draft.label, projectId: draft.projectId || null, itemId: draft.itemId, ...(anyway ? { anyway } : {}) });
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
    void send(clash !== null);
  };
  const cancel = async () => {
    if (!booking || busy) return;
    setBusy(true);
    const refused = await gestures.cancel(booking);
    if (refused === null) return onClose();
    setError({ field: 'save', text: refused });
    setBusy(false);
  };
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
          <Button onClick={onClose}>Fermer</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
            {clash ? (booking ? 'Enregistrer quand même' : 'Réserver quand même') : booking ? 'Enregistrer' : 'Réserver'}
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
          <div className="bookings-clash" role="alert" data-testid="booking-clash">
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
        {error?.field === 'save' && <p role="alert">{error.text}</p>}
      </form>
      {adding && <ThingDialog thing={null} onClose={() => setAdding(false)} onSaved={(t) => set({ thingId: t.id })} />}
    </Modal>
  );
}

/** Ce que la fenêtre propose pour un jour, puis pour les dates d’un élément. */
export const morningOf = (day: string): Span => ({ startAt: `${day}T09:00`, endAt: `${day}T10:00` });
export const daysOf = (from: string, to: string | null): Span => wholeDays(from, to !== null && to >= from && to <= addDays(from, 365) ? to : from);
