/**
 * « Ce qui reste avant la clôture » (D-1115) : dans la fiche du projet, les éléments ouverts un par un, puis les réservations et les déroulés
 * encore prévus ; dans la fenêtre de clôture, les réservations à annuler avec elle. Rien n'est fermé ni annulé sans un geste.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { spanText, thingText } from '../../../core/bookings/words';
import type { Booking } from '../../../core/contracts/api/bookings';
import type { Project } from '../../../core/contracts/entities';
import { closureTodo, type ClosureTodoGroup } from '../../../core/domain/closure-remaining';
import { toIsoDate } from '../../../core/domain/dates';
import { runsheetState } from '../../../core/runsheets/model';
import { call, type CallFn } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDate, formatDateTime } from '../../components/dates';
import { ReadFailed } from '../../components/query-state';
import { plural } from '../../components/text';
import { Button, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import './closure-todo.css';

/** Lignes montrées par type avant « Tout montrer ». */
const SHOWN = 8;

const nowMoment = (): string => {
  const d = new Date();
  return `${toIsoDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Réservations du projet qui ne sont pas finies. */
function useUpcomingBookings(projectId: string) {
  return useQuery(() => call('bookings.list', { from: nowMoment(), projectId }), [projectId], (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('booking')));
}

function Group({ group, open }: { group: ClosureTodoGroup; open: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const rows = all ? group.rows : group.rows.slice(0, SHOWN);
  return (
    <div data-closure-type={group.typeKey}>
      <h4>
        {group.label} ({group.rows.length})
      </h4>
      <ul>
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" className="link-button" onClick={() => open(r.id)}>
              <span className="ref">{r.ref}</span> {r.title}
            </button>{' '}
            <span className="small muted">{[r.stateLabel, r.owner].filter(Boolean).join(', ')}</span>
            {r.due && <span className={`small ${r.late ? 'closure-todo-late' : 'muted'}`}> {r.late ? `en retard, prévu le ${formatDate(r.due)}` : `pour le ${formatDate(r.due)}`}</span>}
          </li>
        ))}
      </ul>
      {group.rows.length > SHOWN && !all && (
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Tout montrer : {group.label.toLowerCase()}
        </Button>
      )}
    </div>
  );
}

export function ClosureTodo({ ctx, project }: { ctx: ProjectContext; project: Project }) {
  const [open, setOpen] = useState(false);
  const def = ctx.method?.definition;
  const groups = useMemo(() => (def && Array.isArray(def.objectTypes) ? closureTodo(def, ctx.items ?? [], toIsoDate(new Date())) : []), [def, ctx.items]);
  const bookings = useUpcomingBookings(project.id);
  const runsheets = useQuery(() => call('runsheet.list', { projectId: project.id }), [project.id], (n) => n.some((x) => x.projectId === project.id));
  const items = groups.reduce((n, g) => n + g.rows.length, 0);
  const late = groups.reduce((n, g) => n + g.rows.filter((r) => r.late).length, 0);
  const planned = (runsheets.data ?? []).filter((r) => r.itemStopped === null && ['preparation', 'running', 'back'].includes(runsheetState(r)));
  const count = [
    items > 0 && `${plural(items, 'élément ouvert', 'éléments ouverts')}${late > 0 ? `, dont ${late} en retard` : ''}`,
    (bookings.data?.length ?? 0) > 0 && plural(bookings.data!.length, 'réservation à venir ou en cours', 'réservations à venir ou en cours'),
    planned.length > 0 && plural(planned.length, 'déroulé à terminer', 'déroulés à terminer'),
  ].filter(Boolean);
  const failed = bookings.error ?? runsheets.error;
  const reading = !failed && (!bookings.data || !runsheets.data);
  return (
    <details className="closure-todo" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="closure-todo">
      <summary>
        <strong>Ce qui reste avant la clôture</strong> <span className="small muted">{count.length > 0 ? count.join(', ') : reading || failed ? '' : 'rien'}</span>
      </summary>
      {open && (
        <>
          {bookings.error && <ReadFailed what="les réservations du projet" error={bookings.error} onRetry={bookings.reload} testId="closure-bookings-non-lues" />}
          {runsheets.error && <ReadFailed what="les déroulés du projet" error={runsheets.error} onRetry={runsheets.reload} testId="closure-runsheets-non-lus" />}
          {reading && <Spinner label="Lecture des réservations et des déroulés…" />}
          {count.length === 0 && !reading && !failed && <p className="small">Tout est terminé : aucun élément ouvert, aucune réservation, aucun déroulé.</p>}
          {groups.map((g) => (
            <Group key={g.typeKey} group={g} open={ctx.openItem} />
          ))}
          {(bookings.data?.length ?? 0) > 0 && (
            <div data-closure-type="bookings">
              <h4>Salles et matériel réservés ({bookings.data!.length})</h4>
              <ul>
                {bookings.data!.map((b) => (
                  <li key={b.id}>
                    {thingText(b.thingName, b.quantity)} <span className="small muted">{[spanText(b), b.label].filter(Boolean).join(', ')}</span>
                  </li>
                ))}
              </ul>
              <p className="small muted">La fenêtre de clôture propose d’annuler celles qui n’ont pas commencé.</p>
            </div>
          )}
          {planned.length > 0 && (
            <div data-closure-type="runsheets">
              <h4>Déroulés à terminer ({planned.length})</h4>
              <ul>
                {planned.map((r) => (
                  <li key={r.id}>
                    {r.title} <span className="small muted">{formatDateTime(r.startAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </details>
  );
}

export interface BookingRelease {
  node: ReactNode;
  count: number;
  cancel(inBatch: CallFn): Promise<void>;
}

/** Fenêtre de clôture : annuler les réservations à venir que la personne peut annuler, si elle le demande. */
export function useBookingRelease(projectId: string): BookingRelease {
  const [on, setOn] = useState(false);
  const read = useUpcomingBookings(projectId);
  const mine: Booking[] = (read.data ?? []).filter((b) => b.may !== null && b.startAt > nowMoment());
  // Commencée, elle garde la trace de ce qui a servi : la clôture ne l'efface pas.
  const started = (read.data ?? []).filter((b) => b.startAt <= nowMoment()).length;
  const others = (read.data?.length ?? 0) - mine.length - started;
  const node = read.error ? (
    <ReadFailed what="les réservations du projet" error={read.error} onRetry={read.reload} testId="closure-bookings-non-lues" />
  ) : (read.data?.length ?? 0) === 0 ? null : (
    <div className="closure-release" data-testid="closure-release">
      {mine.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Annuler {mine.length === 1 ? 'la réservation' : `les ${mine.length} réservations`} de salle ou de matériel à venir
        </label>
      )}
      <p className="small muted">
        {mine.slice(0, 5).map((b) => `${thingText(b.thingName, b.quantity)} (${spanText(b)})`).join(', ')}
        {mine.length > 5 ? '…' : mine.length > 0 ? '.' : ''}
        {started > 0 ? ` ${plural(started, 'réservation déjà commencée reste', 'réservations déjà commencées restent')}.` : ''}
        {others > 0 ? ` ${plural(others, 'réservation ne peut pas être annulée', 'réservations ne peuvent pas être annulées')} par vous.` : ''}
      </p>
    </div>
  );
  return {
    node,
    count: on ? mine.length : 0,
    cancel: async (inBatch) => {
      for (const b of mine) await inBatch('bookings.cancel', { id: b.id });
    },
  };
}
